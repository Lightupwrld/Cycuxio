// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title CycuxStream
/// @notice Per-second payment streaming for x402-gated resources and agent-to-agent payments on ARC L1.
/// @dev ARC's native gas token is USDC, so streams here move native value (msg.value) directly.
contract CycuxStream {
    enum Status {
        Active,
        Paused,
        Cancelled,
        Completed
    }

    struct Stream {
        address sender;
        address receiver;
        uint256 deposit;           // total deposited amount
        uint256 ratePerSecond;     // wei-equivalent per second
        uint256 startTime;
        uint256 endTime;           // startTime + (deposit / ratePerSecond), extendable
        uint256 withdrawn;         // amount already withdrawn by receiver
        uint256 pausedAt;          // timestamp when paused, 0 if not paused
        uint256 pausedAccum;       // accumulated paused duration, subtracted from elapsed time
        Status status;
    }

    uint256 public nextStreamId;
    mapping(uint256 => Stream) public streams;

    // sender/receiver => list of stream ids, for cheap off-chain indexing
    mapping(address => uint256[]) public streamsBySender;
    mapping(address => uint256[]) public streamsByReceiver;

    event StreamCreated(
        uint256 indexed streamId,
        address indexed sender,
        address indexed receiver,
        uint256 deposit,
        uint256 ratePerSecond,
        uint256 startTime,
        uint256 endTime
    );
    event StreamWithdrawn(uint256 indexed streamId, address indexed receiver, uint256 amount);
    event StreamToppedUp(uint256 indexed streamId, uint256 amount, uint256 newEndTime);
    event StreamPaused(uint256 indexed streamId, uint256 timestamp);
    event StreamResumed(uint256 indexed streamId, uint256 timestamp);
    event StreamCancelled(uint256 indexed streamId, uint256 refundToSender, uint256 paidToReceiver);
    event StreamCompleted(uint256 indexed streamId);

    modifier onlySender(uint256 streamId) {
        require(streams[streamId].sender == msg.sender, "Cycux: not stream sender");
        _;
    }

    modifier onlyReceiver(uint256 streamId) {
        require(streams[streamId].receiver == msg.sender, "Cycux: not stream receiver");
        _;
    }

    modifier streamExists(uint256 streamId) {
        require(streams[streamId].sender != address(0), "Cycux: stream does not exist");
        _;
    }

    /// @notice Open a new payment stream, funded with native value.
    /// @param receiver Address (agent, API, or another stream contract) receiving the stream.
    /// @param ratePerSecond Rate at which funds unlock, in wei/sec.
    function createStream(address receiver, uint256 ratePerSecond)
        external
        payable
        returns (uint256 streamId)
    {
        require(receiver != address(0), "Cycux: invalid receiver");
        require(msg.value > 0, "Cycux: deposit required");
        require(ratePerSecond > 0, "Cycux: invalid rate");

        uint256 duration = msg.value / ratePerSecond;
        require(duration > 0, "Cycux: deposit too small for rate");

        streamId = nextStreamId++;
        uint256 start = block.timestamp;

        streams[streamId] = Stream({
            sender: msg.sender,
            receiver: receiver,
            deposit: msg.value,
            ratePerSecond: ratePerSecond,
            startTime: start,
            endTime: start + duration,
            withdrawn: 0,
            pausedAt: 0,
            pausedAccum: 0,
            status: Status.Active
        });

        streamsBySender[msg.sender].push(streamId);
        streamsByReceiver[receiver].push(streamId);

        emit StreamCreated(streamId, msg.sender, receiver, msg.value, ratePerSecond, start, start + duration);
    }

    /// @notice Add more funds to an existing stream, extending its end time.
    function topUp(uint256 streamId) external payable streamExists(streamId) onlySender(streamId) {
        require(msg.value > 0, "Cycux: no value sent");
        Stream storage s = streams[streamId];
        require(s.status == Status.Active || s.status == Status.Paused, "Cycux: stream not active");

        s.deposit += msg.value;
        uint256 extraDuration = msg.value / s.ratePerSecond;
        s.endTime += extraDuration;

        emit StreamToppedUp(streamId, msg.value, s.endTime);
    }

    /// @notice Amount currently available for the receiver to withdraw.
    function getAvailableBalance(uint256 streamId) public view streamExists(streamId) returns (uint256) {
        Stream storage s = streams[streamId];
        if (s.status == Status.Cancelled) return 0;

        uint256 effectiveNow = _effectiveElapsedEnd(s);
        uint256 elapsed = effectiveNow > s.startTime ? effectiveNow - s.startTime : 0;
        uint256 unlocked = elapsed * s.ratePerSecond;

        if (unlocked > s.deposit) unlocked = s.deposit;
        if (unlocked < s.withdrawn) return 0;
        return unlocked - s.withdrawn;
    }

    function _effectiveElapsedEnd(Stream storage s) internal view returns (uint256) {
        uint256 nowTs = block.timestamp > s.endTime ? s.endTime : block.timestamp;
        if (s.status == Status.Paused) {
            nowTs = s.pausedAt;
        }
        uint256 accum = s.pausedAccum;
        if (nowTs <= s.startTime + accum) return s.startTime;
        return nowTs - accum;
    }

    /// @notice Receiver withdraws whatever has unlocked so far.
    function withdraw(uint256 streamId) external streamExists(streamId) onlyReceiver(streamId) {
        uint256 available = getAvailableBalance(streamId);
        require(available > 0, "Cycux: nothing to withdraw");

        Stream storage s = streams[streamId];
        s.withdrawn += available;

        if (s.withdrawn >= s.deposit) {
            s.status = Status.Completed;
            emit StreamCompleted(streamId);
        }

        (bool ok, ) = payable(s.receiver).call{value: available}("");
        require(ok, "Cycux: transfer failed");

        emit StreamWithdrawn(streamId, s.receiver, available);
    }

    /// @notice Sender pauses the stream; unlocked funds stop accruing until resumed.
    function pause(uint256 streamId) external streamExists(streamId) onlySender(streamId) {
        Stream storage s = streams[streamId];
        require(s.status == Status.Active, "Cycux: stream not active");
        s.status = Status.Paused;
        s.pausedAt = block.timestamp;
        emit StreamPaused(streamId, block.timestamp);
    }

    /// @notice Sender resumes a paused stream.
    function resume(uint256 streamId) external streamExists(streamId) onlySender(streamId) {
        Stream storage s = streams[streamId];
        require(s.status == Status.Paused, "Cycux: stream not paused");
        s.pausedAccum += block.timestamp - s.pausedAt;
        s.pausedAt = 0;
        s.status = Status.Active;
        emit StreamResumed(streamId, block.timestamp);
    }

    /// @notice Cancel a stream: receiver gets whatever unlocked, sender gets the remainder back.
    function cancel(uint256 streamId) external streamExists(streamId) onlySender(streamId) {
        Stream storage s = streams[streamId];
        require(s.status == Status.Active || s.status == Status.Paused, "Cycux: stream not cancellable");

        uint256 available = getAvailableBalance(streamId);
        uint256 refund = s.deposit - s.withdrawn - available;

        s.status = Status.Cancelled;
        s.withdrawn += available;

        if (available > 0) {
            (bool okReceiver, ) = payable(s.receiver).call{value: available}("");
            require(okReceiver, "Cycux: receiver transfer failed");
        }
        if (refund > 0) {
            (bool okSender, ) = payable(s.sender).call{value: refund}("");
            require(okSender, "Cycux: sender refund failed");
        }

        emit StreamCancelled(streamId, refund, available);
    }

    function isActive(uint256 streamId) external view streamExists(streamId) returns (bool) {
        Stream storage s = streams[streamId];
        return s.status == Status.Active && block.timestamp < s.endTime;
    }

    function getStream(uint256 streamId) external view streamExists(streamId) returns (Stream memory) {
        return streams[streamId];
    }

    function getStreamsBySender(address sender) external view returns (uint256[] memory) {
        return streamsBySender[sender];
    }

    function getStreamsByReceiver(address receiver) external view returns (uint256[] memory) {
        return streamsByReceiver[receiver];
    }
}
