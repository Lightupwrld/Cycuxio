import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY || "";
const ARC_RPC_URL = process.env.ARC_TESTNET_RPC_URL || "https://rpc-testnet.arc.network";
const ARC_CHAIN_ID = Number(process.env.ARC_TESTNET_CHAIN_ID || 9999); // placeholder, replace with real ARC chain id

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    arcTestnet: {
      url: ARC_RPC_URL,
      chainId: ARC_CHAIN_ID,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
    },
    hardhat: {},
  },
  etherscan: {
    apiKey: {
      arcTestnet: process.env.ARC_EXPLORER_API_KEY || "",
    },
    customChains: [
      {
        network: "arcTestnet",
        chainId: ARC_CHAIN_ID,
        urls: {
          apiURL: process.env.ARC_EXPLORER_API_URL || "https://explorer-testnet.arc.network/api",
          browserURL: process.env.ARC_EXPLORER_URL || "https://explorer-testnet.arc.network",
        },
      },
    ],
  },
};

export default config;
