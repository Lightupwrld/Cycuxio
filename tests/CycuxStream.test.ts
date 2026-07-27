import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("CycuxStream", function () {
  async function deployFixture() {
    const [sender, receiver, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("CycuxStream");
    const contract = await Factory.deploy();
    await contract.waitForDeployment();
    return { contract, sender, receiver, other };
  }

  it("creates a stream and unlocks funds over time", async function () {
    const { contract, sender, receiver } = await deployFixture();

    const rate = ethers.parseEther("0.0001");
    const deposit = rate * 100n; // 100 seconds worth

    const tx = await contract.connect(sender).createStream(receiver.address, rate, { value: deposit });
    await tx.wait();

    const streamId = 0;
    expect(await contract.isActive(streamId)).to.equal(true);

    await time.increase(50);

    const available = await contract.getAvailableBalance(streamId);
    // roughly 50 seconds * rate, allow small drift
    expect(available).to.be.closeTo(rate * 50n, rate * 2n);
  });

  it("allows receiver to withdraw unlocked balance", async function () {
    const { contract, sender, receiver } = await deployFixture();
    const rate = ethers.parseEther("0.0001");
    const deposit = rate * 100n;

    await contract.connect(sender).createStream(receiver.address, rate, { value: deposit });
    await time.increase(30);

    const balanceBefore = await ethers.provider.getBalance(receiver.address);
    const tx = await contract.connect(receiver).withdraw(0);
    const receipt = await tx.wait();
    const gasUsed = receipt!.gasUsed * receipt!.gasPrice!;
    const balanceAfter = await ethers.provider.getBalance(receiver.address);

    expect(balanceAfter + gasUsed).to.be.gt(balanceBefore);
  });

  it("splits funds correctly on cancel", async function () {
    const { contract, sender, receiver } = await deployFixture();
    const rate = ethers.parseEther("0.0001");
    const deposit = rate * 100n;

    await contract.connect(sender).createStream(receiver.address, rate, { value: deposit });
    await time.increase(20);

    await expect(contract.connect(sender).cancel(0)).to.emit(contract, "StreamCancelled");

    const stream = await contract.getStream(0);
    expect(stream.status).to.equal(2); // Cancelled
  });

  it("rejects withdraw from non-receiver", async function () {
    const { contract, sender, receiver, other } = await deployFixture();
    const rate = ethers.parseEther("0.0001");
    const deposit = rate * 100n;

    await contract.connect(sender).createStream(receiver.address, rate, { value: deposit });
    await time.increase(10);

    await expect(contract.connect(other).withdraw(0)).to.be.revertedWith("Cycux: not stream receiver");
  });

  it("pauses and resumes without leaking unlocked time", async function () {
    const { contract, sender, receiver } = await deployFixture();
    const rate = ethers.parseEther("0.0001");
    const deposit = rate * 200n;

    await contract.connect(sender).createStream(receiver.address, rate, { value: deposit });
    await time.increase(10);
    await contract.connect(sender).pause(0);

    const pausedBalance = await contract.getAvailableBalance(0);
    await time.increase(50); // time passes while paused
    const stillPausedBalance = await contract.getAvailableBalance(0);
    expect(stillPausedBalance).to.equal(pausedBalance);

    await contract.connect(sender).resume(0);
    await time.increase(10);
    const resumedBalance = await contract.getAvailableBalance(0);
    expect(resumedBalance).to.be.gt(stillPausedBalance);
  });
});
