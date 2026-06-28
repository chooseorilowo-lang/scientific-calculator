/* ================================================================
   SCIENTIFIC CALCULATOR — script.js
   Features: Trig (sin/cos/tan + inverses + hyp), log/ln/log2,
   powers, roots, factorial, nCr, nPr, GCD, LCM, mod, bitwise
   AND/OR/XOR, memory (STO/RCL/MC/M+), DEG↔RAD, SHIFT, HYP,
   constants π & e, floor/ceil/round, percent, sign, random.
================================================================ */

"use strict";

/* ── State ────────────────────────────────────────────────────── */
let currentInput  = "0";   // what is shown on main display
let expressionStr = "";     // secondary line (history / pending)
let lastResult    = null;   // last calculated value
let hasResult     = false;  // did we just press = ?
let shiftOn       = false;
let hypOn         = false;
let angleMode     = "DEG";  // "DEG" | "RAD"
let memory        = 0;
let pendingOp     = null;   // for two-operand sci functions (nthRoot, logBase, nCr, nPr, gcd, lcm)
let pendingLeft   = null;
let awaitSecond   = false;  // waiting for the second operand

/* ── DOM refs ─────────────────────────────────────────────────── */
const displayEl    = document.getElementById("display");
const expressionEl = document.getElementById("expression");
const angleModeEl  = document.getElementById("angleMode");
const shiftIndEl   = document.getElementById("shiftIndicator");
const hypIndEl     = document.getElementById("hypIndicator");
const memIndEl     = document.getElementById("memIndicator");

/* ── Helpers ──────────────────────────────────────────────────── */
function toRad(x)  { return angleMode === "DEG" ? x * Math.PI / 180 : x; }
function toDeg(x)  { return angleMode === "DEG" ? x * 180 / Math.PI : x; }

function factorial(n) {
  n = Math.round(n);
  if (n < 0)  return NaN;
  if (n > 170) return Infinity;
  if (n === 0 || n === 1) return 1;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function gcd(a, b) {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) { [a, b] = [b, a % b]; }
  return a;
}

function lcm(a, b) {
  const g = gcd(a, b);
  return g === 0 ? 0 : Math.abs(a * b) / g;
}

function nPr(n, r) {
  n = Math.round(n); r = Math.round(r);
  if (r < 0 || r > n) return NaN;
  return factorial(n) / factorial(n - r);
}

function nCr(n, r) {
  n = Math.round(n); r = Math.round(r);
  if (r < 0 || r > n) return NaN;
  return factorial(n) / (factorial(r) * factorial(n - r));
}

function parseCurrentInput() {
  // Handle scientific notation entry like "1.5E3" → 1500
  const v = parseFloat(currentInput.replace(/E/g, "e"));
  return isNaN(v) ? NaN : v;
}

function formatResult(v) {
  if (!isFinite(v)) return isNaN(v) ? "Error" : (v > 0 ? "Infinity" : "-Infinity");
  // avoid floating-point dust e.g. 0.1+0.2
  let s = String(parseFloat(v.toPrecision(12)));
  // if abs value > 1e12 or < 1e-7, use toExponential
  if (Math.abs(v) >= 1e13 || (Math.abs(v) < 1e-7 && v !== 0)) {
    s = v.toExponential(6).replace(/\.?0+e/, "e");
  }
  return s;
}

/* ── Display ──────────────────────────────────────────────────── */
function updateDisplay(val) {
  displayEl.textContent = val;
  displayEl.classList.toggle("error", val === "Error" || val === "Infinity" || val === "-Infinity");
}

function refreshDisplay() {
  updateDisplay(currentInput === "" ? "0" : currentInput);
  expressionEl.textContent = expressionStr;
}

/* ── Input helpers ────────────────────────────────────────────── */
function insertChar(ch) {
  // After a completed calculation, start fresh unless continuing with digits
  if (hasResult) {
    // If digit/decimal: start new number
    if ("0123456789.".includes(ch)) {
      currentInput  = "";
      expressionStr = "";
      lastResult    = null;
    }
    hasResult = false;
  }

  // Dot guard
  if (ch === "." && currentInput.includes(".")) return;
  // Leading zero guard
  if (ch === "0" && currentInput === "0") return;
  if ("123456789".includes(ch) && currentInput === "0") {
    currentInput = ch;
  } else if (ch === "E") {
    if (currentInput.includes("E")) return;
    if (currentInput === "" || currentInput === "0") currentInput = "1";
    currentInput += "E";
  } else {
    if (currentInput === "0" && ch !== ".") {
      currentInput = ch;
    } else {
      currentInput += ch;
    }
  }
  refreshDisplay();
}

function insertOp(op) {
  // resolve any pending two-operand if user chains
  if (awaitSecond && pendingLeft !== null) {
    resolveSecondOperand();
  }

  hasResult = false;
  let displayOp;
  switch (op) {
    case "+": displayOp = " + "; break;
    case "-": displayOp = " − "; break;
    case "*": displayOp = " × "; break;
    case "/": displayOp = " ÷ "; break;
    case "^": displayOp = " ^ "; break;
    case "mod": displayOp = " mod "; break;
    case "&": displayOp = " AND "; break;
    case "|": displayOp = " OR "; break;
    case "xor": displayOp = " XOR "; break;
    default:  displayOp = ` ${op} `;
  }

  const left = parseCurrentInput();
  // Build expression string for history line
  expressionStr = formatResult(left) + displayOp;
  pendingLeft = left;
  pendingOp   = op;
  currentInput = "0";
  awaitSecond  = false; // basic ops wait for next key, not a special two-operand flow
  refreshDisplay();
}

function insertConst(name) {
  if (hasResult) { currentInput = ""; expressionStr = ""; hasResult = false; }
  let val;
  switch (name) {
    case "PI": val = Math.PI; break;
    case "E":  val = Math.E;  break;
    default:   return;
  }
  currentInput = formatResult(val);
  refreshDisplay();
}

/* ── Single-operand scientific functions ─────────────────────── */
function applyFn(fn) {
  const x = parseCurrentInput();

  if (["nthRoot","logBase","nCr","nPr","gcd","lcm"].includes(fn)) {
    // Two-operand sci functions: store x as left operand, wait for second
    pendingLeft  = x;
    pendingOp    = fn;
    awaitSecond  = true;
    hasResult    = false;
    const labels = {
      nthRoot: "ʸ√", logBase: "logᵧ", nCr: "C", nPr: "P", gcd: "GCD", lcm: "LCM"
    };
    expressionStr = formatResult(x) + ` ${labels[fn]} `;
    currentInput  = "0";
    refreshDisplay();
    return;
  }

  let result;
  let label = fn;

  switch (fn) {
    // ── powers & roots
    case "sq":      result = x * x;                         label = `(${x})²`; break;
    case "cube":    result = x * x * x;                     label = `(${x})³`; break;
    case "sqrt":    result = x < 0 ? NaN : Math.sqrt(x);   label = `√(${x})`; break;
    case "cbrt":    result = Math.cbrt(x);                  label = `∛(${x})`; break;
    case "inv":     result = x === 0 ? NaN : 1 / x;        label = `1/(${x})`; break;

    // ── log / exp
    case "log10":   result = x <= 0 ? NaN : Math.log10(x); label = `log(${x})`; break;
    case "ln":      result = x <= 0 ? NaN : Math.log(x);   label = `ln(${x})`;  break;
    case "log2":    result = x <= 0 ? NaN : Math.log2(x);  label = `log₂(${x})`; break;
    case "exp":     result = Math.exp(x);                   label = `e^(${x})`; break;
    case "10x":     result = Math.pow(10, x);               label = `10^(${x})`; break;
    case "2x":      result = Math.pow(2,  x);               label = `2^(${x})`;  break;

    // ── combinatorics / number theory
    case "fact":    result = factorial(x);                  label = `${x}!`; break;
    case "abs":     result = Math.abs(x);                   label = `|${x}|`; break;
    case "sign":    result = Math.sign(x);                  label = `sgn(${x})`; break;
    case "floor":   result = Math.floor(x);                 label = `⌊${x}⌋`; break;
    case "ceil":    result = Math.ceil(x);                  label = `⌈${x}⌉`; break;
    case "round":   result = Math.round(x);                 label = `rnd(${x})`; break;
    case "percent": result = x / 100;                       label = `${x}%`; break;
    case "negate":  result = -x;                            label = `-(${x})`; break;
    case "randint": result = Math.random();                  label = "RAN#"; break;

    default: result = NaN;
  }

  expressionStr = `${label} =`;
  currentInput  = isNaN(result) ? "Error" : formatResult(result);
  lastResult    = result;
  hasResult     = true;
  refreshDisplay();
}

/* ── Trig ─────────────────────────────────────────────────────── */
function applyTrig(fn) {
  const x = parseCurrentInput();
  let result;
  let label;

  // If HYP is on, use hyperbolic versions
  if (hypOn) {
    switch (fn) {
      case "sin":  result = Math.sinh(x); label = `sinh(${x})`; break;
      case "cos":  result = Math.cosh(x); label = `cosh(${x})`; break;
      case "tan":  result = Math.tanh(x); label = `tanh(${x})`; break;
      case "asin": result = Math.asinh(x); label = `sinh⁻¹(${x})`; break;
      case "acos": result = Math.acosh(x); label = `cosh⁻¹(${x})`; break;
      case "atan": result = Math.atanh(x); label = `tanh⁻¹(${x})`; break;
      case "cot":  result = 1 / Math.tanh(x); label = `coth(${x})`; break;
      default: result = NaN;
    }
  } else {
    switch (fn) {
      case "sin":  result = Math.sin(toRad(x));   label = `sin(${x})`; break;
      case "cos":  result = Math.cos(toRad(x));   label = `cos(${x})`; break;
      case "tan":  {
        const r = toRad(x);
        result = Math.abs(Math.cos(r)) < 1e-14 ? NaN : Math.tan(r);
        label = `tan(${x})`;
        break;
      }
      case "asin": {
        result = x < -1 || x > 1 ? NaN : toDeg(Math.asin(x));
        label = `sin⁻¹(${x})`;
        break;
      }
      case "acos": {
        result = x < -1 || x > 1 ? NaN : toDeg(Math.acos(x));
        label = `cos⁻¹(${x})`;
        break;
      }
      case "atan": result = toDeg(Math.atan(x));  label = `tan⁻¹(${x})`; break;
      case "cot":  {
        const r2 = toRad(x);
        result = Math.abs(Math.sin(r2)) < 1e-14 ? NaN : 1 / Math.tan(r2);
        label = `cot(${x})`;
        break;
      }
      default: result = NaN;
    }
  }

  // tiny floating-point cleanup for exact values
  if (Math.abs(result) < 1e-14) result = 0;

  expressionStr = `${label} =`;
  currentInput  = isNaN(result) ? "Error" : formatResult(result);
  lastResult    = result;
  hasResult     = true;
  refreshDisplay();

  if (hypOn) toggleHyp();   // auto-off after use
  if (shiftOn) toggleShift(); // auto-off after use
}

/* ── Two-operand resolver ─────────────────────────────────────── */
function resolveSecondOperand() {
  const right = parseCurrentInput();
  const left  = pendingLeft;
  let result;
  let label;

  switch (pendingOp) {
    case "nthRoot":
      result = right <= 0 ? NaN : Math.pow(left, 1 / right);
      label  = `${right}√(${left})`;
      break;
    case "logBase":
      result = left <= 0 || right <= 0 || right === 1 ? NaN : Math.log(left) / Math.log(right);
      label  = `log_${right}(${left})`;
      break;
    case "nCr":
      result = nCr(left, right);
      label  = `C(${left},${right})`;
      break;
    case "nPr":
      result = nPr(left, right);
      label  = `P(${left},${right})`;
      break;
    case "gcd":
      result = gcd(left, right);
      label  = `GCD(${left},${right})`;
      break;
    case "lcm":
      result = lcm(left, right);
      label  = `LCM(${left},${right})`;
      break;
    default:
      result = NaN;
      label  = "?";
  }

  expressionStr = `${label} =`;
  currentInput  = isNaN(result) ? "Error" : formatResult(result);
  lastResult    = result;
  hasResult     = true;
  awaitSecond   = false;
  pendingLeft   = null;
  pendingOp     = null;
  refreshDisplay();
}

/* ── Calculate (= button) ─────────────────────────────────────── */
function calculate() {
  // If waiting for second operand of a sci function
  if (awaitSecond && pendingLeft !== null) {
    resolveSecondOperand();
    return;
  }

  // If a binary op is pending, evaluate it
  if (pendingOp !== null && pendingLeft !== null) {
    const left  = pendingLeft;
    const right = parseCurrentInput();
    let result;
    let opLabel;

    switch (pendingOp) {
      case "+":   result = left + right;                opLabel = "+";    break;
      case "-":   result = left - right;                opLabel = "−";    break;
      case "*":   result = left * right;                opLabel = "×";    break;
      case "/":   result = right === 0 ? NaN : left / right; opLabel = "÷"; break;
      case "^":   result = Math.pow(left, right);       opLabel = "^";    break;
      case "mod": result = right === 0 ? NaN : left % right; opLabel = "mod"; break;
      case "&":   result = (left | 0) & (right | 0);   opLabel = "AND";  break;
      case "|":   result = (left | 0) | (right | 0);   opLabel = "OR";   break;
      case "xor": result = (left | 0) ^ (right | 0);   opLabel = "XOR";  break;
      default:    result = NaN; opLabel = "?";
    }

    expressionStr = `${formatResult(left)} ${opLabel} ${formatResult(right)} =`;
    currentInput  = isNaN(result) ? "Error" : formatResult(result);
    lastResult    = result;
    hasResult     = true;
    pendingLeft   = null;
    pendingOp     = null;
    refreshDisplay();
    return;
  }

  // Nothing pending — just refresh
  hasResult = true;
  expressionStr = `${currentInput} =`;
  refreshDisplay();
}

/* ── Control buttons ──────────────────────────────────────────── */
function allClear() {
  currentInput  = "0";
  expressionStr = "";
  lastResult    = null;
  hasResult     = false;
  pendingLeft   = null;
  pendingOp     = null;
  awaitSecond   = false;
  if (shiftOn) toggleShift();
  if (hypOn)   toggleHyp();
  refreshDisplay();
}

function clearEntry() {
  currentInput = "0";
  refreshDisplay();
}

function backspace() {
  if (hasResult) { allClear(); return; }
  if (currentInput.length <= 1 || currentInput === "Error") {
    currentInput = "0";
  } else {
    currentInput = currentInput.slice(0, -1);
    if (currentInput === "-") currentInput = "0";
  }
  refreshDisplay();
}

/* ── Mode toggles ─────────────────────────────────────────────── */
function toggleAngle() {
  angleMode = angleMode === "DEG" ? "RAD" : "DEG";
  angleModeEl.textContent = angleMode;
}

function toggleShift() {
  shiftOn = !shiftOn;
  const btn = document.getElementById("shiftBtn");
  btn.classList.toggle("btn-active", shiftOn);
  shiftIndEl.classList.toggle("hidden", !shiftOn);
  shiftIndEl.classList.toggle("active", shiftOn);
}

function toggleHyp() {
  hypOn = !hypOn;
  const btn = document.getElementById("hypBtn");
  btn.classList.toggle("btn-active", hypOn);
  hypIndEl.classList.toggle("hidden", !hypOn);
  hypIndEl.classList.toggle("active", hypOn);
}

/* ── Memory ───────────────────────────────────────────────────── */
function memStore() {
  memory = parseCurrentInput();
  memIndEl.classList.remove("hidden");
  memIndEl.classList.add("active");
}

function memRecall() {
  currentInput = formatResult(memory);
  hasResult    = false;
  refreshDisplay();
}

function memClear() {
  memory = 0;
  memIndEl.classList.add("hidden");
  memIndEl.classList.remove("active");
}

function memAdd() {
  memory += parseCurrentInput();
  memIndEl.classList.remove("hidden");
  memIndEl.classList.add("active");
}

/* ── Keyboard support ─────────────────────────────────────────── */
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;

  if (k >= "0" && k <= "9")     { e.preventDefault(); insertChar(k); return; }
  if (k === ".")                 { e.preventDefault(); insertChar("."); return; }
  if (k === "+")                 { e.preventDefault(); insertOp("+");   return; }
  if (k === "-")                 { e.preventDefault(); insertOp("-");   return; }
  if (k === "*")                 { e.preventDefault(); insertOp("*");   return; }
  if (k === "/")                 { e.preventDefault(); insertOp("/");   return; }
  if (k === "^")                 { e.preventDefault(); insertOp("^");   return; }
  if (k === "%")                 { e.preventDefault(); applyFn("percent"); return; }
  if (k === "Enter" || k === "="){ e.preventDefault(); calculate();     return; }
  if (k === "Backspace")         { e.preventDefault(); backspace();      return; }
  if (k === "Escape")            { e.preventDefault(); allClear();       return; }
  if (k === "(" )                { e.preventDefault(); insertChar("("); return; }
  if (k === ")" )                { e.preventDefault(); insertChar(")"); return; }
  if (k.toLowerCase() === "s")   { e.preventDefault(); applyTrig("sin"); return; }
  if (k.toLowerCase() === "c")   { e.preventDefault(); applyTrig("cos"); return; }
  if (k.toLowerCase() === "t")   { e.preventDefault(); applyTrig("tan"); return; }
  if (k.toLowerCase() === "l")   { e.preventDefault(); applyFn("log10"); return; }
  if (k.toLowerCase() === "n")   { e.preventDefault(); applyFn("ln");    return; }
  if (k.toLowerCase() === "r")   { e.preventDefault(); applyFn("sqrt");  return; }
  if (k === "!")                 { e.preventDefault(); applyFn("fact");   return; }
});

/* ── Init ─────────────────────────────────────────────────────── */
refreshDisplay();