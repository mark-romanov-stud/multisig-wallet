// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract MultiSigWallet {
    struct Transaction {
        address to;
        uint256 value;
        bytes data;
        bool executed;
        uint256 numConfirmations;
    }

    address[] private _owners;
    uint256 public immutable requiredConfirmations;

    mapping(address owner => bool) public isOwner;
    mapping(uint256 txIndex => mapping(address owner => bool)) public isConfirmed;

    Transaction[] private _transactions;

    event Deposit(address indexed sender, uint256 amount, uint256 balance);
    event SubmitTransaction(
        address indexed owner,
        uint256 indexed txIndex,
        address indexed to,
        uint256 value,
        bytes data
    );
    event ConfirmTransaction(address indexed owner, uint256 indexed txIndex);
    event RevokeConfirmation(address indexed owner, uint256 indexed txIndex);
    event ExecuteTransaction(address indexed owner, uint256 indexed txIndex);

    modifier onlyOwner() {
        require(isOwner[msg.sender], "MultiSigWallet: caller is not an owner");
        _;
    }

    modifier txExists(uint256 txIndex) {
        require(txIndex < _transactions.length, "MultiSigWallet: transaction does not exist");
        _;
    }

    modifier notExecuted(uint256 txIndex) {
        require(!_transactions[txIndex].executed, "MultiSigWallet: transaction already executed");
        _;
    }

    modifier notConfirmed(uint256 txIndex) {
        require(!isConfirmed[txIndex][msg.sender], "MultiSigWallet: transaction already confirmed");
        _;
    }

    constructor(address[] memory owners_, uint256 requiredConfirmations_) {
        require(owners_.length > 0, "MultiSigWallet: owners required");
        require(
            requiredConfirmations_ > 0 && requiredConfirmations_ <= owners_.length,
            "MultiSigWallet: invalid confirmation threshold"
        );

        for (uint256 i = 0; i < owners_.length; i++) {
            address owner = owners_[i];

            require(owner != address(0), "MultiSigWallet: owner is zero address");
            require(!isOwner[owner], "MultiSigWallet: owner is not unique");

            isOwner[owner] = true;
            _owners.push(owner);
        }

        requiredConfirmations = requiredConfirmations_;
    }

    receive() external payable {
        emit Deposit(msg.sender, msg.value, address(this).balance);
    }

    fallback() external payable {
        if (msg.value > 0) {
            emit Deposit(msg.sender, msg.value, address(this).balance);
        }
    }

    function owners() external view returns (address[] memory) {
        return _owners;
    }

    function transactionCount() external view returns (uint256) {
        return _transactions.length;
    }

    function getTransaction(uint256 txIndex)
        external
        view
        txExists(txIndex)
        returns (address to, uint256 value, bytes memory data, bool executed, uint256 numConfirmations)
    {
        Transaction storage transaction = _transactions[txIndex];

        return (
            transaction.to,
            transaction.value,
            transaction.data,
            transaction.executed,
            transaction.numConfirmations
        );
    }

    function submitTransaction(address to, uint256 value, bytes calldata data)
        external
        onlyOwner
        returns (uint256 txIndex)
    {
        require(to != address(0), "MultiSigWallet: recipient is zero address");

        txIndex = _transactions.length;
        _transactions.push(
            Transaction({
                to: to,
                value: value,
                data: data,
                executed: false,
                numConfirmations: 0
            })
        );

        emit SubmitTransaction(msg.sender, txIndex, to, value, data);
    }

    function confirmTransaction(uint256 txIndex)
        external
        onlyOwner
        txExists(txIndex)
        notExecuted(txIndex)
        notConfirmed(txIndex)
    {
        Transaction storage transaction = _transactions[txIndex];
        transaction.numConfirmations += 1;
        isConfirmed[txIndex][msg.sender] = true;

        emit ConfirmTransaction(msg.sender, txIndex);
    }

    function revokeConfirmation(uint256 txIndex)
        external
        onlyOwner
        txExists(txIndex)
        notExecuted(txIndex)
    {
        require(isConfirmed[txIndex][msg.sender], "MultiSigWallet: transaction not confirmed");

        Transaction storage transaction = _transactions[txIndex];
        transaction.numConfirmations -= 1;
        isConfirmed[txIndex][msg.sender] = false;

        emit RevokeConfirmation(msg.sender, txIndex);
    }

    function executeTransaction(uint256 txIndex)
        external
        onlyOwner
        txExists(txIndex)
        notExecuted(txIndex)
    {
        Transaction storage transaction = _transactions[txIndex];

        require(
            transaction.numConfirmations >= requiredConfirmations,
            "MultiSigWallet: cannot execute transaction"
        );

        transaction.executed = true;

        (bool success,) = transaction.to.call{value: transaction.value}(transaction.data);
        require(success, "MultiSigWallet: transaction failed");

        emit ExecuteTransaction(msg.sender, txIndex);
    }
}
