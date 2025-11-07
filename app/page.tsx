"use client";

import React, { useState } from "react";

/**
 * Scientific Calculator (Next.js / React)
 * - Safe expression evaluation using tokenization + shunting-yard + RPN evaluation.
 * - Trig functions accept degrees (user-friendly).
 * - Supported: + - * / % ^, parentheses, unary -, functions: sin, cos, tan, asin, acos, atan, sqrt, ln, log, abs, exp
 * - Constants: pi, e
 */

type Token =
  | { type: "number"; value: number }
  | { type: "op"; value: string }
  | { type: "func"; value: string }
  | { type: "paren"; value: "(" | ")" }
  | { type: "comma" }
  | { type: "const"; value: string };

// type guard for paren tokens
function isParenToken(token: Token): token is { type: "paren"; value: "(" | ")" } {
  return token.type === "paren";
}

const FUNCTIONS: Record<string, { fn: (...args: number[]) => number; arity: number }> = {
  sin: { fn: (x) => Math.sin((x * Math.PI) / 180), arity: 1 },
  cos: { fn: (x) => Math.cos((x * Math.PI) / 180), arity: 1 },
  tan: { fn: (x) => Math.tan((x * Math.PI) / 180), arity: 1 },
  asin: { fn: (x) => (Math.asin(x) * 180) / Math.PI, arity: 1 },
  acos: { fn: (x) => (Math.acos(x) * 180) / Math.PI, arity: 1 },
  atan: { fn: (x) => (Math.atan(x) * 180) / Math.PI, arity: 1 },
  sqrt: { fn: (x) => Math.sqrt(x), arity: 1 },
  ln: { fn: (x) => Math.log(x), arity: 1 },
  log: { fn: (x) => Math.log10(x), arity: 1 },
  abs: { fn: (x) => Math.abs(x), arity: 1 },
  exp: { fn: (x) => Math.exp(x), arity: 1 },
  max: { fn: (...xs) => Math.max(...xs), arity: 2 },
  min: { fn: (...xs) => Math.min(...xs), arity: 2 },
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

function isLetter(ch: string) {
  return /[a-zA-Z]/.test(ch);
}
function isDigit(ch: string) {
  return /[0-9]/.test(ch);
}

// Tokenizer
function tokenize(expr: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const s = expr.trim();

  while (i < s.length) {
    const ch = s[i];

    if (ch === " " || ch === "\t" || ch === "\n") {
      i++;
      continue;
    }

    if (isDigit(ch) || (ch === "." && isDigit(s[i + 1] || ""))) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const numStr = s.slice(i, j);
      const value = Number(numStr);
      if (Number.isNaN(value)) throw new Error("Invalid number " + numStr);
      out.push({ type: "number", value });
      i = j;
      continue;
    }

    if (isLetter(ch)) {
      let j = i;
      while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
      const name = s.slice(i, j).toLowerCase();
      if (name in FUNCTIONS) out.push({ type: "func", value: name });
      else if (name in CONSTANTS) out.push({ type: "const", value: name });
      else throw new Error(`Unknown identifier '${name}'`);
      i = j;
      continue;
    }

    if (ch === "(" || ch === ")") {
      out.push({ type: "paren", value: ch as "(" | ")" });
      i++;
      continue;
    }

    if (ch === ",") {
      out.push({ type: "comma" });
      i++;
      continue;
    }

    if ("+-*/^%".includes(ch)) {
      out.push({ type: "op", value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character '${ch}'`);
  }

  return out;
}

// Shunting-yard
function toRPN(tokens: Token[]): Token[] {
  const output: Token[] = [];
  const ops: Token[] = [];
  const prec: Record<string, number> = { "+": 2, "-": 2, "*": 3, "/": 3, "%": 3, "^": 4 };
  const rightAssoc = (op: string) => op === "^";

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token.type === "number" || token.type === "const") output.push(token);
    else if (token.type === "func") ops.push(token);
    else if (token.type === "comma") {
      while (ops.length && !(isParenToken(ops[ops.length - 1]) && ops[ops.length - 1].value === "(")) {
        output.push(ops.pop()!);
      }
      if (!ops.length) throw new Error("Misplaced comma or parentheses");
    } else if (token.type === "op") {
      const op1 = token.value;
      const prev = tokens[i - 1];
      const isUnary =
        op1 === "-" &&
        (i === 0 ||
          (prev &&
            (prev.type === "op" || (isParenToken(prev) && prev.value === "(") || prev.type === "comma" || prev.type === "func")));

      if (isUnary) {
        ops.push({ type: "op", value: "u-" });
        continue;
      }

      while (ops.length) {
        const top = ops[ops.length - 1];
        if (top.type !== "op") break;
        const op2 = top.value;
        const p1 = prec[op1] ?? 0;
        const p2 = prec[op2] ?? 0;
        if ((rightAssoc(op1) && p1 < p2) || (!rightAssoc(op1) && p1 <= p2)) {
          output.push(ops.pop()!);
        } else break;
      }
      ops.push(token);
    } else if (isParenToken(token)) {
      if (token.value === "(") ops.push(token);
      else {
        while (ops.length && !(isParenToken(ops[ops.length - 1]) && ops[ops.length - 1].value === "(")) {
          output.push(ops.pop()!);
        }
        if (!ops.length) throw new Error("Mismatched parentheses");
        ops.pop(); // pop '('
        if (ops.length && ops[ops.length - 1].type === "func") output.push(ops.pop()!);
      }
    }
  }

  while (ops.length) {
    const t = ops.pop()!;
    if (isParenToken(t)) throw new Error("Mismatched parentheses");
    output.push(t);
  }

  return output;
}

// Evaluate RPN
function evalRPN(rpn: Token[]): number {
  const stack: number[] = [];

  for (const token of rpn) {
    if (token.type === "number") stack.push(token.value);
    else if (token.type === "const") stack.push(CONSTANTS[token.value]);
    else if (token.type === "op") {
      const op = token.value;
      if (op === "u-") {
        if (stack.length < 1) throw new Error("Unary minus with no operand");
        stack.push(-stack.pop()!);
        continue;
      }
      if (stack.length < 2) throw new Error("Operator with insufficient operands");
      const b = stack.pop()!;
      const a = stack.pop()!;
      switch (op) {
        case "+": stack.push(a + b); break;
        case "-": stack.push(a - b); break;
        case "*": stack.push(a * b); break;
        case "/": stack.push(a / b); break;
        case "%": stack.push(a % b); break;
        case "^": stack.push(Math.pow(a, b)); break;
      }
    } else if (token.type === "func") {
      const meta = FUNCTIONS[token.value];
      if (!meta) throw new Error("Unknown function " + token.value);
      if (stack.length < meta.arity) throw new Error(`Function ${token.value} expects ${meta.arity} args`);
      const args = new Array<number>(meta.arity).fill(0).map(() => stack.pop()!).reverse();
      stack.push(meta.fn(...args));
    }
  }

  if (stack.length !== 1) throw new Error("Invalid expression");
  return stack[0];
}

// Top-level evaluation
function evaluateExpression(expr: string): number {
  const cleaned = expr.replace(/\s+/g, "");
  if (cleaned === "") throw new Error("Empty expression");
  const tokens = tokenize(cleaned);
  const rpn = toRPN(tokens);
  const value = evalRPN(rpn);
  if (!Number.isFinite(value)) throw new Error("Non-finite result");
  return value;
}

// UI Component
export default function ScientificCalculatorPage() {
  const [expr, setExpr] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");

  const buttons = [
    ["sin(", "cos(", "tan(", "asin(", "acos(", "atan("],
    ["sqrt(", "ln(", "log(", "abs(", "exp(", "pi"],
    ["7", "8", "9", "/", "%", "e"],
    ["4", "5", "6", "*", "^", "("],
    ["1", "2", "3", "-", ")", "DEL"],
    ["0", ".", "+", "CLEAR", "ANS", "="],
  ];

  const onBtn = (val: string) => {
    setError("");
    if (val === "CLEAR") {
      setExpr("");
      setOutput("");
      setError("");
      return;
    }
    if (val === "DEL") {
      setExpr((s) => s.slice(0, -1));
      return;
    }
    if (val === "ANS") {
      setExpr((s) => s + (output || ""));
      return;
    }
    if (val === "=") {
      try {
        const valnum = evaluateExpression(expr);
        const asStr = Number.isInteger(valnum)
          ? String(valnum)
          : String(Number(valnum.toPrecision(12)));
        setOutput(asStr);
        setError("");
      } catch (err: any) {
        setOutput("");
        setError(err.message || "Error");
      }
      return;
    }
    setExpr((s) => s + val);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-slate-900 to-slate-800">
      <div className="w-full max-w-2xl bg-slate-900/80 rounded-2xl p-6 shadow-xl">
        <h2 className="text-center text-2xl font-semibold text-white mb-4">
          Scientific Calculator
        </h2>

        <div className="mb-3">
          <input
            className="w-full bg-slate-800 text-white p-3 rounded-md text-right text-lg border border-slate-700"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="Type expression or use buttons... (e.g. 2+3*sqrt(9))"
          />
        </div>

        <div className="flex gap-3 mb-4">
          <div className="flex-1 p-3 rounded-md bg-slate-800 border border-slate-700 text-right">
            <div className="text-slate-400 text-sm">Result</div>
            <div className="text-lg text-emerald-400 font-mono">{output || "—"}</div>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-2">
          {buttons.flat().map((b, i) => {
            const wide = b === "CLEAR" ? "col-span-2" : "";
            const special =
              b === "="
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : b === "CLEAR"
                ? "bg-rose-600 hover:bg-rose-700 text-white"
                : b === "DEL"
                ? "bg-yellow-600 hover:bg-yellow-700 text-white"
                : "bg-slate-700 hover:bg-slate-600 text-white";
            return (
              <button
                key={i}
                onClick={() => onBtn(b)}
                className={`${wide} ${special} py-3 rounded-md text-sm`}
                title={b}
              >
                {b}
              </button>
            );
          })}
        </div>

        <div className="mt-4 text-slate-400 text-sm text-center">
          <strong>© {new Date().getFullYear()}</strong> Create by Md. Azim Uddin 
        </div>
      </div>
    </div>
  );
}
