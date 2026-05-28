import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.connect();

describe("MultiSigWallet", function () {
  async function deployWalletFixture(requiredConfirmations = 2) {
    const [owner1, owner2, owner3, recipient, nonOwner] = await ethers.getSigners();
    const owners = [owner1.address, owner2.address, owner3.address];
    const wallet = await ethers.deployContract("MultiSigWallet", [
      owners,
      requiredConfirmations,
    ]);
    const recipientContract = await ethers.deployContract("TestRecipient");

    return {
      wallet,
      owner1,
      owner2,
      owner3,
      recipient,
      nonOwner,
      owners,
      recipientContract,
    };
  }

  it("deploys with owners and a confirmation threshold", async function () {
    const { wallet, owners } = await deployWalletFixture();

    expect(await wallet.owners()).to.deep.equal(owners);
    expect(await wallet.requiredConfirmations()).to.equal(2n);
    expect(await wallet.transactionCount()).to.equal(0n);

    for (const owner of owners) {
      expect(await wallet.isOwner(owner)).to.equal(true);
    }
  });

  it("rejects invalid initialization parameters", async function () {
    const [owner1, owner2] = await ethers.getSigners();

    await expect(ethers.deployContract("MultiSigWallet", [[], 1])).to.be.revertedWith(
      "MultiSigWallet: owners required",
    );

    await expect(
      ethers.deployContract("MultiSigWallet", [[owner1.address, owner2.address], 0]),
    ).to.be.revertedWith("MultiSigWallet: invalid confirmation threshold");

    await expect(
      ethers.deployContract("MultiSigWallet", [[owner1.address, owner2.address], 3]),
    ).to.be.revertedWith("MultiSigWallet: invalid confirmation threshold");

    await expect(
      ethers.deployContract("MultiSigWallet", [[owner1.address, owner1.address], 1]),
    ).to.be.revertedWith("MultiSigWallet: owner is not unique");
  });

  it("accepts Ether deposits and emits a deposit event", async function () {
    const { wallet, nonOwner } = await deployWalletFixture();
    const amount = ethers.parseEther("2");

    await expect(nonOwner.sendTransaction({ to: await wallet.getAddress(), value: amount }))
      .to.emit(wallet, "Deposit")
      .withArgs(nonOwner.address, amount, amount);

    expect(await ethers.provider.getBalance(await wallet.getAddress())).to.equal(amount);
  });

  it("lets an owner submit a transaction", async function () {
    const { wallet, owner1, recipient } = await deployWalletFixture();
    const value = ethers.parseEther("1");

    await expect(wallet.connect(owner1).submitTransaction(recipient.address, value, "0x"))
      .to.emit(wallet, "SubmitTransaction")
      .withArgs(owner1.address, 0n, recipient.address, value, "0x");

    const transaction = await wallet.getTransaction(0);
    expect(transaction.to).to.equal(recipient.address);
    expect(transaction.value).to.equal(value);
    expect(transaction.executed).to.equal(false);
    expect(transaction.numConfirmations).to.equal(0n);
  });

  it("blocks non-owners from submitting, confirming, revoking, or executing", async function () {
    const { wallet, owner1, recipient, nonOwner } = await deployWalletFixture();

    await wallet.connect(owner1).submitTransaction(recipient.address, 1n, "0x");

    await expect(
      wallet.connect(nonOwner).submitTransaction(recipient.address, 1n, "0x"),
    ).to.be.revertedWith("MultiSigWallet: caller is not an owner");

    await expect(wallet.connect(nonOwner).confirmTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: caller is not an owner",
    );

    await expect(wallet.connect(nonOwner).revokeConfirmation(0)).to.be.revertedWith(
      "MultiSigWallet: caller is not an owner",
    );

    await expect(wallet.connect(nonOwner).executeTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: caller is not an owner",
    );
  });

  it("confirms and revokes transaction confirmations", async function () {
    const { wallet, owner1, owner2, recipient } = await deployWalletFixture();

    await wallet.submitTransaction(recipient.address, 1n, "0x");

    await expect(wallet.connect(owner1).confirmTransaction(0))
      .to.emit(wallet, "ConfirmTransaction")
      .withArgs(owner1.address, 0n);

    await expect(wallet.connect(owner1).confirmTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: transaction already confirmed",
    );

    await wallet.connect(owner2).confirmTransaction(0);

    let transaction = await wallet.getTransaction(0);
    expect(transaction.numConfirmations).to.equal(2n);

    await expect(wallet.connect(owner1).revokeConfirmation(0))
      .to.emit(wallet, "RevokeConfirmation")
      .withArgs(owner1.address, 0n);

    transaction = await wallet.getTransaction(0);
    expect(transaction.numConfirmations).to.equal(1n);
    expect(await wallet.isConfirmed(0, owner1.address)).to.equal(false);
    expect(await wallet.isConfirmed(0, owner2.address)).to.equal(true);
  });

  it("executes only after reaching the confirmation threshold", async function () {
    const { wallet, owner1, owner2, owner3, recipient } = await deployWalletFixture();
    const walletAddress = await wallet.getAddress();
    const fundingAmount = ethers.parseEther("3");
    const transferAmount = ethers.parseEther("1");

    await owner1.sendTransaction({ to: walletAddress, value: fundingAmount });
    await wallet.submitTransaction(recipient.address, transferAmount, "0x");
    await wallet.connect(owner1).confirmTransaction(0);

    await expect(wallet.connect(owner3).executeTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: cannot execute transaction",
    );

    await wallet.connect(owner2).confirmTransaction(0);

    const walletBalanceBefore = await ethers.provider.getBalance(walletAddress);
    const recipientBalanceBefore = await ethers.provider.getBalance(recipient.address);
    const execute = await wallet.connect(owner3).executeTransaction(0);

    await expect(execute)
      .to.emit(wallet, "ExecuteTransaction")
      .withArgs(owner3.address, 0n);

    expect(await ethers.provider.getBalance(walletAddress)).to.equal(
      walletBalanceBefore - transferAmount,
    );
    expect(await ethers.provider.getBalance(recipient.address)).to.equal(
      recipientBalanceBefore + transferAmount,
    );

    const transaction = await wallet.getTransaction(0);
    expect(transaction.executed).to.equal(true);

    await expect(wallet.connect(owner3).executeTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: transaction already executed",
    );
  });

  it("executes arbitrary calldata for token-style interactions", async function () {
    const { wallet, owner1, owner2, recipientContract } = await deployWalletFixture();
    const callData = recipientContract.interface.encodeFunctionData("record", [42n]);

    await wallet.submitTransaction(await recipientContract.getAddress(), 0n, callData);
    await wallet.connect(owner1).confirmTransaction(0);
    await wallet.connect(owner2).confirmTransaction(0);
    await wallet.executeTransaction(0);

    expect(await recipientContract.lastNumber()).to.equal(42n);
  });

  it("reverts invalid and failing transactions", async function () {
    const { wallet, owner1, owner2, recipient, recipientContract } = await deployWalletFixture();

    await expect(wallet.getTransaction(0)).to.be.revertedWith(
      "MultiSigWallet: transaction does not exist",
    );

    await expect(wallet.submitTransaction(ethers.ZeroAddress, 0n, "0x")).to.be.revertedWith(
      "MultiSigWallet: recipient is zero address",
    );

    await expect(wallet.revokeConfirmation(0)).to.be.revertedWith(
      "MultiSigWallet: transaction does not exist",
    );

    await wallet.submitTransaction(recipient.address, 0n, "0x");
    await expect(wallet.revokeConfirmation(0)).to.be.revertedWith(
      "MultiSigWallet: transaction not confirmed",
    );

    await recipientContract.setShouldReject(true);
    await wallet.submitTransaction(await recipientContract.getAddress(), 0n, "0x");
    await wallet.connect(owner1).confirmTransaction(1);
    await wallet.connect(owner2).confirmTransaction(1);

    await expect(wallet.executeTransaction(1)).to.be.revertedWith(
      "MultiSigWallet: transaction failed",
    );

    const transaction = await wallet.getTransaction(1);
    expect(transaction.executed).to.equal(false);
  });
});
