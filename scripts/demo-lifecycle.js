import fs from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.connect();

async function main() {
  const [owner1, owner2, owner3, recipient] = await ethers.getSigners();
  const owners = [owner1.address, owner2.address, owner3.address];
  const requiredConfirmations = 2;
  const transferAmount = ethers.parseEther("1");
  const initialFunding = ethers.parseEther("3");

  const wallet = await ethers.deployContract("MultiSigWallet", [owners, requiredConfirmations]);
  await wallet.waitForDeployment();

  const walletAddress = await wallet.getAddress();

  const fundingTx = await owner1.sendTransaction({
    to: walletAddress,
    value: initialFunding,
  });
  await fundingTx.wait();

  const submitTx = await wallet.submitTransaction(recipient.address, transferAmount, "0x");
  const submitReceipt = await submitTx.wait();
  const submitEvent = submitReceipt.logs.find((log) => log.fragment?.name === "SubmitTransaction");
  const txIndex = submitEvent.args.txIndex;

  const confirmTx1 = await wallet.connect(owner1).confirmTransaction(txIndex);
  await confirmTx1.wait();

  const confirmTx2 = await wallet.connect(owner2).confirmTransaction(txIndex);
  await confirmTx2.wait();

  const executeTx = await wallet.connect(owner3).executeTransaction(txIndex);
  await executeTx.wait();

  const transaction = await wallet.getTransaction(txIndex);
  const walletBalance = await ethers.provider.getBalance(walletAddress);
  const recipientBalance = await ethers.provider.getBalance(recipient.address);

  const deployment = {
    network: "localhost",
    wallet: walletAddress,
    owners,
    requiredConfirmations,
    recipient: recipient.address,
    deploymentTx: wallet.deploymentTransaction()?.hash ?? null,
    fundingTx: fundingTx.hash,
    submitTx: submitTx.hash,
    txIndex: txIndex.toString(),
    confirmTx1: confirmTx1.hash,
    confirmTx2: confirmTx2.hash,
    executeTx: executeTx.hash,
    transactionExecuted: transaction.executed,
    transactionConfirmations: transaction.numConfirmations.toString(),
    walletBalance: walletBalance.toString(),
    recipientBalance: recipientBalance.toString(),
  };

  await fs.mkdir("deployments", { recursive: true });
  await fs.writeFile("deployments/local-demo.json", `${JSON.stringify(deployment, null, 2)}\n`);

  console.log("Wallet:", walletAddress);
  console.log("Deployment transaction:", deployment.deploymentTx);
  console.log("Funding transaction:", fundingTx.hash);
  console.log("Submitted transaction index:", txIndex.toString());
  console.log("Submit transaction:", submitTx.hash);
  console.log("Confirm transaction 1:", confirmTx1.hash);
  console.log("Confirm transaction 2:", confirmTx2.hash);
  console.log("Execute transaction:", executeTx.hash);
  console.log("Executed:", transaction.executed);
  console.log("Confirmations:", transaction.numConfirmations.toString());
  console.log("Wallet balance after execution:", ethers.formatEther(walletBalance), "ETH");
  console.log("Recipient balance:", ethers.formatEther(recipientBalance), "ETH");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
