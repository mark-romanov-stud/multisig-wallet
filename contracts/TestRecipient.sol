// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract TestRecipient {
    event Received(address indexed sender, uint256 amount);
    event Called(address indexed sender, uint256 value, uint256 number);

    bool public shouldReject;
    uint256 public lastNumber;

    receive() external payable {
        if (shouldReject) {
            revert("TestRecipient: rejected");
        }

        emit Received(msg.sender, msg.value);
    }

    function setShouldReject(bool shouldReject_) external {
        shouldReject = shouldReject_;
    }

    function record(uint256 number) external payable {
        if (shouldReject) {
            revert("TestRecipient: rejected");
        }

        lastNumber = number;
        emit Called(msg.sender, msg.value, number);
    }
}
