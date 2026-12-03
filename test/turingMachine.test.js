// Verify the shared engine against presets, a custom machine, and its stop conditions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validateMachineConfig } from "../js/jsonLoader.js";
import { TuringMachine } from "../js/turingMachine.js";

const presets = JSON.parse(readFileSync(new URL("../public/presets.json", import.meta.url), "utf8"));
const movementConfig = {
    ...presets.binary,
    transitions: {
        q0: { "_": { write: "1", move: "L", nextState: "q1" } },
        q1: {
            "_": { write: "0", move: "R", nextState: "q1" },
            "1": { write: "1", move: "S", nextState: "q_accept" }
        }
    }
};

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

test("the engine records left, right, and stay moves with tape snapshots", () => {
    validateMachineConfig(movementConfig);
    const machine = new TuringMachine(movementConfig);
    assert.deepEqual(machine.run(), { status: "Accepted", steps: 3, state: "q_accept" });
    const trace = machine.history.map(entry => [
        entry.move, entry.headBefore, entry.headAfter, entry.nextState, [...entry.tape]
    ]);
    assert.deepEqual(trace, [
        ["L", 0, -1, "q1", [[0, "1"]]],
        ["R", -1, 0, "q1", [[0, "1"], [-1, "0"]]],
        ["S", 0, 0, "q_accept", [[0, "1"], [-1, "0"]]]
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
    const machine = new TuringMachine(movementConfig);
    machine.maxSteps = 2;
    assert.equal(machine.run().status, "Step Limit Reached");
    assert.equal(machine.history.length, 2);
    assert.equal(machine.step(), null);

    machine.reset();
    assert.equal(machine.tape.size, 0);
    assert.equal(machine.history.length, 0);
    assert.equal(machine.head, 0);
    machine.maxSteps = 3;
    assert.equal(machine.run().status, "Accepted");
});
