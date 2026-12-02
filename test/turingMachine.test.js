// Verify the shared engine against the shipped presets and its stop conditions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TuringMachine } from "../js/turingMachine.js";

const presets = JSON.parse(readFileSync(new URL("../public/presets.json", import.meta.url), "utf8"));

for (const [preset, input, expectedTape] of [
    ["binary", "111", "1000"],
    ["addition", "111011", "11111"],
    ["multiplication", "11101111", "111111111111"]
]) {
    test(`${presets[preset].name} computes the expected result`, () => {
        const machine = new TuringMachine(presets[preset], input);
        assert.equal(machine.run().state, machine.acceptState);
        const tape = [...machine.tape.entries()]
            .sort(([left], [right]) => left - right)
            .map(([, symbol]) => symbol)
            .join("");
        assert.equal(tape.replaceAll(machine.blank, ""), expectedTape);
    });
}

test("w#w checks matching strings and a single separator", () => {
    for (const [input, status] of [
        ["101#101", "Accepted"], ["#", "Accepted"], ["101#100", "Rejected"],
        ["1#11", "Rejected"], ["101", "Rejected"], ["1##1", "Rejected"]
    ]) {
        const machine = new TuringMachine(presets.ww, input);
        assert.equal(machine.run().status, status, JSON.stringify(input));
    }
});

test("Busy Beaver records its six transitions and tape snapshots", () => {
    const machine = new TuringMachine(presets.busyBeaver);
    assert.deepEqual(machine.run(), { status: "Accepted", steps: 6, state: "q_accept" });
    const trace = machine.history.map(entry => [
        entry.step, entry.currentState, entry.read, entry.write, entry.move,
        entry.nextState, entry.headBefore, entry.headAfter,
        [-2, -1, 0, 1].map(index => entry.tape.get(index) ?? machine.blank).join("")
    ]);
    assert.deepEqual(trace, [
        [1, "A", "_", "1", "R", "B", 0, 1, "__1_"],
        [2, "B", "_", "1", "L", "A", 1, 0, "__11"],
        [3, "A", "1", "1", "L", "B", 0, -1, "__11"],
        [4, "B", "_", "1", "L", "A", -1, -2, "_111"],
        [5, "A", "_", "1", "R", "B", -2, -1, "1111"],
        [6, "B", "1", "1", "S", "q_accept", -1, -1, "1111"]
    ]);
});

test("input outside the alphabet is rejected before execution", () => {
    assert.throws(() => new TuringMachine(presets.binary, "102"), /Invalid input symbol: 2/);
});

test("an undefined transition stops cleanly without consuming a step", ({ mock }) => {
    const report = mock.method(console, "error", () => {});
    const machine = new TuringMachine({ ...presets.binary, transitions: {} }, "1");
    assert.equal(machine.run().status, "Error");
    assert.equal(machine.steps, 0);
    assert.equal(machine.history.length, 0);
    assert.equal(report.mock.callCount(), 1);
});

test("the step limit halts execution and reset allows a fresh run", () => {
    const machine = new TuringMachine(presets.busyBeaver);
    machine.maxSteps = 5;
    assert.equal(machine.run().status, "Step Limit Reached");
    assert.equal(machine.history.length, 5);
    assert.equal(machine.step(), null);

    machine.reset();
    assert.equal(machine.tape.size, 0);
    assert.equal(machine.history.length, 0);
    assert.equal(machine.head, 0);
    machine.maxSteps = 6;
    assert.equal(machine.run().status, "Accepted");
});
