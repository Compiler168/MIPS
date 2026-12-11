/**
 * Minimal, zero-dependency unit test framework and assertion helpers for ES modules.
 */

export const assert = {
    /**
     * Asserts strict equality (Object.is semantics, distinguishing -0/NaN cleanly).
     */
    strictEqual(actual, expected, message = '') {
        if (!Object.is(actual, expected)) {
            const prefix = message ? `${message}: ` : '';
            throw new Error(`${prefix}Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}.`);
        }
    },

    /**
     * Asserts structural equality for plain arrays and objects.
     */
    deepEqual(actual, expected, message = '') {
        const a = JSON.stringify(actual);
        const e = JSON.stringify(expected);
        if (a !== e) {
            const prefix = message ? `${message}: ` : '';
            throw new Error(`${prefix}Expected ${e}, got ${a}.`);
        }
    },

    /**
     * Asserts that condition is truthy.
     */
    ok(value, message = 'Expected value to be truthy.') {
        if (!value) {
            throw new Error(message);
        }
    },

    /**
     * Asserts that fn throws an error matching an optional RegExp or constructor.
     */
    throws(fn, expected, message = '') {
        let threw = false;
        let caught = null;
        try {
            fn();
        } catch (err) {
            threw = true;
            caught = err;
        }

        const prefix = message ? `${message}: ` : '';
        if (!threw) {
            throw new Error(`${prefix}Expected function to throw an error, but it did not.`);
        }

        if (expected instanceof RegExp && !expected.test(caught.message)) {
            throw new Error(`${prefix}Error message "${caught.message}" did not match ${expected}.`);
        }

        if (typeof expected === 'function' && !(caught instanceof expected)) {
            throw new Error(`${prefix}Expected ${expected.name}, got ${caught.constructor.name}.`);
        }
    }
};

/**
 * Creates an isolated test runner that collects and executes suites of unit tests.
 */
export function createTestRunner() {
    const suites = [];

    function suite(name, registerFn) {
        const tests = [];
        const test = (testName, testFn) => {
            tests.push({ name: testName, fn: testFn });
        };
        registerFn(test);
        suites.push({ name, tests });
    }

    async function run() {
        const start = performance.now();
        let total = 0;
        let passed = 0;
        let failed = 0;
        const suiteResults = [];

        for (const s of suites) {
            const results = [];
            for (const t of s.tests) {
                total++;
                try {
                    await t.fn();
                    passed++;
                    results.push({ name: t.name, passed: true, error: null });
                } catch (err) {
                    failed++;
                    results.push({ name: t.name, passed: false, error: err?.message || String(err) });
                }
            }
            suiteResults.push({ name: s.name, tests: results });
        }

        return {
            total,
            passed,
            failed,
            durationMs: Math.round((performance.now() - start) * 100) / 100,
            suites: suiteResults
        };
    }

    return { suite, run };
}
