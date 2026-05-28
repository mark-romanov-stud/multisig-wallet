import fs from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.connect();

const ETHERSCAN = "https://sepolia.etherscan.io";
const deploymentFile = "deployments/sepolia.json";

async function main() {
  const [owner1, owner2] = await ethers.getSigners();
  if (owner2 === undefined) {
    throw new Error("Set SEPOLIA_SECOND_PRIVATE_KEY for the second multisig owner.");
  }

  const recipientAddress = process.env.RECIPIENT_ADDRESS ?? owner1.address;
  const owners = [owner1.address, owner2.address];
  const requiredConfirmations = 2;
  const transferAmount = ethers.parseEther("0.001");
  const initialFunding = ethers.parseEther("0.003");

  console.log("Owner 1:", owner1.address);
  console.log("Owner 2:", owner2.address);
  console.log("Recipient:", recipientAddress);

  const wallet = await ethers.deployContract("MultiSigWallet", [owners, requiredConfirmations]);
  await wallet.waitForDeployment();

  const walletAddress = await wallet.getAddress();

  const fundingTx = await owner1.sendTransaction({
    to: walletAddress,
    value: initialFunding,
  });
  await fundingTx.wait();

  const submitTx = await wallet.submitTransaction(recipientAddress, transferAmount, "0x");
  const submitReceipt = await submitTx.wait();
  const submitEvent = submitReceipt.logs.find((log) => log.fragment?.name === "SubmitTransaction");
  const txIndex = submitEvent.args.txIndex;

  const confirmTx1 = await wallet.connect(owner1).confirmTransaction(txIndex);
  await confirmTx1.wait();

  const confirmTx2 = await wallet.connect(owner2).confirmTransaction(txIndex);
  await confirmTx2.wait();

  const executeTx = await wallet.connect(owner1).executeTransaction(txIndex);
  await executeTx.wait();

  const transaction = await wallet.getTransaction(txIndex);
  const walletBalance = await ethers.provider.getBalance(walletAddress);
  const recipientBalance = await ethers.provider.getBalance(recipientAddress);

  const deployment = {
    network: "sepolia",
    wallet: walletAddress,
    owners,
    requiredConfirmations,
    recipient: recipientAddress,
    transferAmount: transferAmount.toString(),
    initialFunding: initialFunding.toString(),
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
  await fs.writeFile(deploymentFile, `${JSON.stringify(deployment, null, 2)}\n`);

  console.log("\nAddress");
  console.log("Wallet:", walletAddress);
  console.log("Wallet explorer:", `${ETHERSCAN}/address/${walletAddress}`);

  console.log("\nTransactions");
  console.log("Deployment:", `${ETHERSCAN}/tx/${deployment.deploymentTx}`);
  console.log("Funding:", `${ETHERSCAN}/tx/${deployment.fundingTx}`);
  console.log("Submit:", `${ETHERSCAN}/tx/${deployment.submitTx}`);
  console.log("Confirm 1:", `${ETHERSCAN}/tx/${deployment.confirmTx1}`);
  console.log("Confirm 2:", `${ETHERSCAN}/tx/${deployment.confirmTx2}`);
  console.log("Execute:", `${ETHERSCAN}/tx/${deployment.executeTx}`);

  console.log("\nValidation");
  console.log("Transaction index:", txIndex.toString());
  console.log("Executed:", transaction.executed);
  console.log("Confirmations:", transaction.numConfirmations.toString());
  console.log("Wallet balance after execution:", ethers.formatEther(walletBalance), "ETH");
  console.log("Recipient balance:", ethers.formatEther(recipientBalance), "ETH");
  console.log("\nSaved:", deploymentFile);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
