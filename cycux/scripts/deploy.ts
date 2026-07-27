import { ethers, run, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  console.log(`Deploying CycuxStream to network: ${network.name}`);

  const CycuxStream = await ethers.getContractFactory("CycuxStream");
  const contract = await CycuxStream.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`CycuxStream deployed at: ${address}`);

  const artifact = await import(
    path.join(__dirname, "../artifacts/contracts/CycuxStream.sol/CycuxStream.json")
  );

  const deploymentInfo = {
    network: network.name,
    address,
    abi: artifact.abi,
    deployedAt: new Date().toISOString(),
  };

  const outDir = path.join(__dirname, "../deployments");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, `${network.name}.json`),
    JSON.stringify(deploymentInfo, null, 2)
  );

  console.log(`Deployment info saved to deployments/${network.name}.json`);

  // Optional: verify on ARC explorer if API key configured
  if (process.env.ARC_EXPLORER_API_KEY) {
    try {
      await run("verify:verify", { address, constructorArguments: [] });
      console.log("Contract verified on explorer.");
    } catch (err) {
      console.warn("Verification skipped/failed:", (err as Error).message);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
