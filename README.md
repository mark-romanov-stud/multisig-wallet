# Multi-Signature Wallet Assignment

This module implements a simple 2-of-3 style multi-signature wallet with a configurable owner set and confirmation threshold.

## Research And Planning

Multi-signature wallets reduce single-key risk by requiring multiple approved owners before a wallet can execute a transaction. In DeFi operations and governance, this pattern protects treasuries, upgrade controls, and administrative functions from one compromised key or one unilateral signer.

Common open-source multisig designs, including Safe smart accounts and older Gnosis/ConsenSys-style multisigs, use the same core concepts:

- A list of authorized owners.
- A threshold: the minimum owner approvals required before execution.
- A transaction lifecycle: submit, confirm, optionally revoke, execute.
- Events for monitoring and off-chain interfaces.
- Strict access control so only owners can operate the wallet.

Sources reviewed:

- Safe docs, Smart Account concepts: https://docs.safe.global/advanced/smart-account-concepts
- Safe docs, Smart Account overview: https://docs.safe.global/advanced/smart-account-overview
- Gnosis MultiSigWallet archive: https://github.com/gnosis/MultiSigWallet
- ConsenSysMesh MultiSigWallet: https://github.com/ConsenSysMesh/MultiSigWallet

## Requirements

- Owners are provided at deployment.
- The confirmation threshold is provided at deployment.
- Owners must be unique and non-zero.
- Only owners can submit, confirm, revoke, or execute transactions.
- A transaction stores recipient, ETH value, calldata, execution status, and confirmation count.
- Execution requires at least the configured threshold.
- Confirmations can be revoked before execution.
- The wallet supports direct ETH transfers and arbitrary contract calls, including ERC-20 transfers encoded as calldata.

Dynamic owner addition/removal is intentionally excluded to keep the assignment scope focused and reduce governance complexity.

## Contract Design

The main contract is `contracts/MultiSigWallet.sol`.

Important storage:

- `address[] _owners`: deployed owner list.
- `uint256 requiredConfirmations`: immutable threshold.
- `mapping(address => bool) isOwner`: owner lookup.
- `Transaction[] _transactions`: submitted transactions.
- `mapping(uint256 => mapping(address => bool)) isConfirmed`: confirmation tracking.

Important functions:

- `submitTransaction(address to, uint256 value, bytes calldata data)`
- `confirmTransaction(uint256 txIndex)`
- `revokeConfirmation(uint256 txIndex)`
- `executeTransaction(uint256 txIndex)`
- `getTransaction(uint256 txIndex)`
- `owners()`
- `transactionCount()`

Events:

- `Deposit`
- `SubmitTransaction`
- `ConfirmTransaction`
- `RevokeConfirmation`
- `ExecuteTransaction`

## Security Considerations

- Access control is enforced with `onlyOwner`.
- Duplicate owners and zero-address owners are rejected in the constructor.
- Invalid thresholds are rejected.
- Duplicate confirmations are rejected.
- Confirmations cannot be revoked after execution.
- Execution follows checks-effects-interactions by marking the transaction executed before the external call.
- If the external call fails, the whole transaction reverts, including the `executed` state change.
- Arbitrary calldata is powerful and should be used carefully because owners can collectively make any external call from the wallet.

## Usage

Install dependencies and compile:

```bash
npm install
npm run compile
```

Run tests:

```bash
npm test
```

Start a local node:

```bash
npx hardhat node
```

Deploy locally:

```bash
npm run deploy:local
```

Run the full local lifecycle demo:

```bash
npm run demo:local
```

The local demo deploys a 2-of-3 wallet, funds it, submits an ETH transfer, confirms it with two owners, and executes it. Generated local output files are development-only and are not included in this repository.

## Public Explorer Evidence

Sepolia lifecycle was executed with `npm run demo:sepolia`.

- Wallet contract: https://sepolia.etherscan.io/address/0xf77b76afD52070e841DB82Bec2659997A6fF2cAd
- Owner 1: `0xE55B2A96c64296092fcE5eF836085E96210d1fcb`
- Owner 2: `0x34c8517bf71203d4d3E7EBD074E01DE2B9ce2414`
- Required confirmations: `2`
- Recipient: `0xE55B2A96c64296092fcE5eF836085E96210d1fcb`
- Deployment transaction: https://sepolia.etherscan.io/tx/0xc3ae1d4c54398b1a40702dde1d388abaa33d8dfe9df8c81286c16c332dd6dae7
- Funding transaction: https://sepolia.etherscan.io/tx/0x7bfe69f1f9565a0c3a5c78c730b106d73a055006fac3437b207b949b32714648
- Submission transaction: https://sepolia.etherscan.io/tx/0x1dfaba8fa02b99cf94eebc8279f98dd3ebc82a81bf1157cbac8d43e4eab6b6d2
- Confirmation transaction 1: https://sepolia.etherscan.io/tx/0xc26c5b213eb6f4284cf840dc3e0ec96a6ec3303003005745744acd1522695079
- Confirmation transaction 2: https://sepolia.etherscan.io/tx/0x3a868560caab9f9062261be4f74fa00eedec6742352334dc88b26e39f7093fe7
- Execution transaction: https://sepolia.etherscan.io/tx/0x854f4e9d2584c758386d228c0f7cbeae34641aa1684a998ecb227c6a9cdb00a1
- Transaction index: `0`
- Executed: `true`
- Confirmations: `2`
- Wallet balance after execution: `0.002 ETH`

## Screenshots

![Sepolia Lifecycle](./screenshots/sepolia-lifecycle.png)
