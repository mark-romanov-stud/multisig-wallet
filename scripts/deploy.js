import fs from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.connect();

async function main() {
  const [owner1, owner2, owner3] = await ethers.getSigners();
  const owners = [owner1.address, owner2.address, owner3.address];
  const requiredConfirmations = 2;

  const wallet = await ethers.deployContract("MultiSigWallet", [owners, requiredConfirmations]);
  await wallet.waitForDeployment();

  const walletAddress = await wallet.getAddress();
  const deployment = {
    network: "localhost",
    wallet: walletAddress,
    owners,
    requiredConfirmations,
    deploymentTx: wallet.deploymentTransaction()?.hash ?? null,
  };

  await fs.mkdir("deployments", { recursive: true });
  await fs.writeFile("deployments/localhost.json", `${JSON.stringify(deployment, null, 2)}\n`);

  console.log("MultiSigWallet deployed to:", walletAddress);
  console.log("Owners:", owners.join(", "));
  console.log("Required confirmations:", requiredConfirmations);
  console.log("Deployment transaction:", deployment.deploymentTx);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
