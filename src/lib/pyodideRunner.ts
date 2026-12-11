export interface PythonTestCaseResult {
  name: string;
  passed: boolean;
  message?: string;
}

export interface PythonExecutionResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  error?: string;
  durationMs: number;
  syntaxValid: boolean;
  testResults: PythonTestCaseResult[];
}

interface PyodideRuntime {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, value: unknown) => void;
    get: (key: string) => unknown;
    delete: (key: string) => void;
  };
}

let pyodideInstancePromise: Promise<PyodideRuntime> | null = null;
let executionQueue: Promise<unknown> = Promise.resolve();

const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/';

export function isPyodideLoaded(): boolean {
  return pyodideInstancePromise !== null;
}

export async function getPyodideRuntime(): Promise<PyodideRuntime> {
  if (typeof window === 'undefined') {
    throw new Error('Python execution engine runs in the browser only.');
  }
  if (!pyodideInstancePromise) {
    pyodideInstancePromise = (async () => {
      const mod = (await import(
        /* @vite-ignore */ `${PYODIDE_BASE_URL}pyodide.mjs`
      )) as {
        loadPyodide: (config: { indexURL: string }) => Promise<PyodideRuntime>;
      };
      const runtime = await mod.loadPyodide({ indexURL: PYODIDE_BASE_URL });
      return runtime;
    })().catch((err) => {
      pyodideInstancePromise = null;
      throw err;
    });
  }
  return pyodideInstancePromise;
}

/**
 * Runs Python 3 code safely inside in-browser WebAssembly (Pyodide),
 * capturing stdout/stderr, supporting interactive input() lines, and
 * optionally executing verification test suites or user-defined test_* functions.
 */
export async function runPythonCode(
  userCode: string,
  options?: {
    stdinLines?: string[];
    verificationScript?: string;
    runDiscoveredTests?: boolean;
  }
): Promise<PythonExecutionResult> {
  const runTask = async (): Promise<PythonExecutionResult> => {
    const start = performance.now();
    try {
      const py = await getPyodideRuntime();
      py.globals.set('__sq_user_code', userCode);
      py.globals.set('__sq_stdin_lines', options?.stdinLines ?? []);
      py.globals.set('__sq_verify_code', options?.verificationScript ?? '');
      py.globals.set('__sq_run_discovered', Boolean(options?.runDiscoveredTests));

      const rawJson = (await py.runPythonAsync(`
import ast
import builtins
import io
import json
import sys
import traceback
import types

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_orig_stdout = sys.stdout
_orig_stderr = sys.stderr
_orig_input = builtins.input
_stdin_queue = list(__sq_stdin_lines)

# Minimal pytest shim so CS50P-style test files ("import pytest" / "with pytest.raises(...)") run smoothly
class _PytestRaisesCtx:
    def __init__(self, expected_exc):
        self.expected_exc = expected_exc

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type is None:
            name = getattr(self.expected_exc, '__name__', str(self.expected_exc))
            raise AssertionError(f"Expected {name} to be raised, but no exception was raised.")
        if issubclass(exc_type, self.expected_exc):
            return True
        return False

def _pytest_raises(expected_exc):
    return _PytestRaisesCtx(expected_exc)

_pytest_mod = types.ModuleType("pytest")
_pytest_mod.raises = _pytest_raises
sys.modules["pytest"] = _pytest_mod

def _sq_input(prompt=""):
    if prompt:
        _stdout_buf.write(str(prompt))
    if _stdin_queue:
        val = str(_stdin_queue.pop(0))
    else:
        val = "SkillQuest"
    _stdout_buf.write(val + "\\n")
    return val

_syntax_valid = True
_exec_ok = True
_error_msg = ""
_test_results = []

try:
    ast.parse(__sq_user_code)
except SyntaxError as se:
    _syntax_valid = False
    _exec_ok = False
    _error_msg = f"SyntaxError (line {se.lineno}): {se.msg}"
    if se.text:
        _stderr_buf.write(f"Line {se.lineno}: {se.text.rstrip()}\\nSyntaxError: {se.msg}\\n")
    else:
        _stderr_buf.write(f"SyntaxError: {se.msg}\\n")

if _syntax_valid:
    _ns = {"__name__": "__main__"}
    # Also register "project" module alias for Week 6 capstone multi-file tests ("from project import ...")
    _project_mod = types.ModuleType("project")
    sys.modules["project"] = _project_mod
    sys.stdout = _stdout_buf
    sys.stderr = _stderr_buf
    builtins.input = _sq_input
    try:
        exec(compile(__sq_user_code, "solution.py", "exec"), _ns)
        for _k, _v in _ns.items():
            if not _k.startswith("__"):
                setattr(_project_mod, _k, _v)
    except Exception:
        _exec_ok = False
        _tb = traceback.format_exc()
        _stderr_buf.write(_tb)
        _error_msg = _tb.strip().splitlines()[-1] if _tb.strip() else "Runtime error"
    finally:
        sys.stdout = _orig_stdout
        sys.stderr = _orig_stderr
        builtins.input = _orig_input

    if _exec_ok and __sq_verify_code.strip():
        sys.stdout = _stdout_buf
        sys.stderr = _stderr_buf
        builtins.input = _sq_input
        try:
            exec(compile(__sq_verify_code, "unit_tests.py", "exec"), _ns)
            if callable(_ns.get("__sq_run_tests__")):
                _raw_res = _ns["__sq_run_tests__"]()
                if isinstance(_raw_res, list):
                    _test_results = _raw_res
        except Exception:
            _tb2 = traceback.format_exc()
            _test_results.append({
                "name": "Test Harness",
                "passed": False,
                "message": _tb2.strip().splitlines()[-1] if _tb2.strip() else "Test execution failed",
            })
        finally:
            sys.stdout = _orig_stdout
            sys.stderr = _orig_stderr
            builtins.input = _orig_input

    if _exec_ok and __sq_run_discovered:
        _discovered = [
            (k, v) for k, v in _ns.items()
            if k.startswith("test_") and callable(v)
        ]
        if _discovered:
            sys.stdout = _stdout_buf
            sys.stderr = _stderr_buf
            try:
                for _t_name, _t_fn in _discovered:
                    try:
                        _t_fn()
                        _test_results.append({"name": _t_name, "passed": True, "message": "Passed"})
                    except AssertionError as ae:
                        _test_results.append({
                            "name": _t_name,
                            "passed": False,
                            "message": str(ae) or "Assertion failed",
                        })
                    except Exception as ex:
                        _test_results.append({
                            "name": _t_name,
                            "passed": False,
                            "message": f"{type(ex).__name__}: {ex}",
                        })
            finally:
                sys.stdout = _orig_stdout
                sys.stderr = _orig_stderr

json.dumps({
    "ok": _exec_ok,
    "syntaxValid": _syntax_valid,
    "stdout": _stdout_buf.getvalue(),
    "stderr": _stderr_buf.getvalue(),
    "error": _error_msg,
    "testResults": _test_results,
})
      `)) as string;

      try {
        py.globals.delete('__sq_user_code');
        py.globals.delete('__sq_stdin_lines');
        py.globals.delete('__sq_verify_code');
        py.globals.delete('__sq_run_discovered');
      } catch {
        // Ignore cleanup errors
      }

      const parsed = JSON.parse(rawJson) as {
        ok: boolean;
        syntaxValid: boolean;
        stdout: string;
        stderr: string;
        error: string;
        testResults: PythonTestCaseResult[];
      };

      return {
        ok: Boolean(parsed.ok),
        syntaxValid: Boolean(parsed.syntaxValid),
        stdout: parsed.stdout || '',
        stderr: parsed.stderr || '',
        error: parsed.error || undefined,
        durationMs: Math.round(performance.now() - start),
        testResults: Array.isArray(parsed.testResults) ? parsed.testResults : [],
      };
    } catch (err) {
      return {
        ok: false,
        syntaxValid: false,
        stdout: '',
        stderr: '',
        error:
          err instanceof Error
            ? `Python WASM runtime error: ${err.message}`
            : 'Unable to initialize in-browser Python engine.',
        durationMs: Math.round(performance.now() - start),
        testResults: [],
      };
    }
  };

  // Serialize executions so Pyodide globals never collide
  const queued = executionQueue.then(runTask, runTask);
  executionQueue = queued.catch(() => undefined);
  return queued;
}
