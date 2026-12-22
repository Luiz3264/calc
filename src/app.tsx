import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  useColorScheme,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";

const MAX_CHARS = 16;

const KEYS = [
  ["√", "(", ")", "÷"],
  ["7", "8", "9", "×"],
  ["4", "5", "6", "-"],
  ["1", "2", "3", "+"],
  ["%", "0", ".", "="],
];

const OPS = ["%", "(", ")", "√", "÷", "×", "-", "+", "="];

const formatResult = (value: number): string => {
  if (!Number.isFinite(value)) return "error";
  if (Object.is(value, -0) || value === 0) return "0";

  const abs = Math.abs(value);
  const useScientific = abs >= 1e15 || abs < 1e-6;

  // Round to 15 significant digits to suppress IEEE-754 artifacts like 0.1 + 0.2
  const rounded = Number(value.toPrecision(15));
  if (!Number.isFinite(rounded)) return "error";

  if (useScientific) {
    return rounded
      .toExponential(10)
      .replace(/(\.\d*?[1-9])0+(e[+-]?\d+)$/, "$1$2")
      .replace(/\.0+(e[+-]?\d+)$/, "$1");
  }

  const str = String(rounded);
  if (str.includes("e") || str.includes("E")) {
    return str.replace("E", "e");
  }
  return str.length > MAX_CHARS ? str.slice(0, MAX_CHARS) : str;
};

const evaluate = (expr: string): string => {
  try {
    let formatted = expr
      .replace(/(\d+(\.\d+)?)%/g, "($1/100)")
      .replace(/√(\d+(\.\d+)?)/g, "Math.sqrt($1)")
      .replace(/√\(/g, "Math.sqrt(")
      .replace(/(\d|\)|√)\(/g, "$1*(")
      .replace(/\)(\d|√)/g, ")*$1")
      .replace(/(\d)√/g, "$1*√")
      .replace(/√(\d+(\.\d+)?)/g, "Math.sqrt($1)")
      .replace(/×/g, "*")
      .replace(/÷/g, "/");

    formatted = formatted.replace(/[+\-*/]+$/, "");

    const openCount = (formatted.match(/\(/g) || []).length;
    const closeCount = (formatted.match(/\)/g) || []).length;
    if (openCount > closeCount) {
      formatted += ")".repeat(openCount - closeCount);
    }

    if (!/^[0-9+\-*/().\sMath.sqrt]+$/.test(formatted)) return "error";
    if (/√/.test(formatted)) return "error";

    const result = Function(`"use strict"; return (${formatted})`)();
    if (typeof result !== "number" || !Number.isFinite(result)) return "error";

    return formatResult(result);
  } catch {
    return "error";
  }
};

export default function App() {
  const [expr, setExpr] = useState("0");
  const [reset, setReset] = useState(false);

  const theme = useColorScheme();
  const fg = theme === "dark" ? "white" : "black";
  const bg = theme === "dark" ? "black" : "white";

  const getFontSize = (len: number) => {
    if (len <= 5) return 64;
    if (len <= 10) return 64 - 8;
    if (len <= 15) return 64 - 16;
    return 64 - 24;
  };

  const clearAll = () => {
    setExpr("0");
    setReset(false);
  };

  const tap = (k: string) => {
    if (k === "⌫") {
      if (expr === "error" || reset) {
        clearAll();
        return;
      }
      setExpr((prev) => (prev.length <= 1 ? "0" : prev.slice(0, -1)));
      return;
    }

    if (k === "=") {
      const res = evaluate(expr);
      setExpr(res);
      setReset(true);
      return;
    }

    const isOp = ["+", "-", "×", "÷"].includes(k);

    // Clear the previous result on the next button press so it disappears
    if (expr === "error" || reset) {
      let next = "0";
      if (k === ".") next = "0.";
      else if (k === "(") next = "(";
      else if (k === ")" || k === "%") next = "0";
      else if (!isOp) next = k;
      else if (k === "-") next = "-";

      setExpr(next.slice(0, MAX_CHARS));
      setReset(false);
      return;
    }

    setExpr((prev) => {
      const last = prev.slice(-1);
      let next = prev;

      if (isOp) {
        if (prev === "0" && k === "-") {
          next = "-";
        } else if (["+", "-", "×", "÷"].includes(last)) {
          next = prev.slice(0, -1) + k;
        } else {
          next = prev + k;
        }
      } else if (k === "(") {
        next = prev === "0" ? "(" : prev + "(";
      } else if (k === ")") {
        const open = (prev.match(/\(/g) || []).length;
        const close = (prev.match(/\)/g) || []).length;
        const canClose =
          open > close && !["+", "-", "×", "÷", "(", ".", "√"].includes(last);
        if (!canClose) return prev;
        next = prev + ")";
      } else if (k === "√") {
        if (last === ".") return prev;
        next = prev === "0" ? "√" : prev + "√";
      } else if (k === "%") {
        if (["+", "-", "×", "÷", "(", ".", "√"].includes(last)) return prev;
        next = prev + "%";
      } else if (k === ".") {
        const lastNumber = prev.split(/[+\-×÷()√]/).pop() || "";
        if (lastNumber.includes(".")) return prev;
        next = lastNumber === "" ? prev + "0." : prev + ".";
      } else {
        next = prev === "0" ? k : prev + k;
      }

      if (next.length > MAX_CHARS) return prev;
      return next;
    });
  };

  return (
    <SafeAreaView style={[style.body, { backgroundColor: bg }]}>
      <View style={style.displayRow}>
        <TouchableOpacity
          style={style.displayBox}
          activeOpacity={0.5}
          onPress={async () => {
            await Clipboard.setStringAsync(expr);
          }}
        >
          <Text
            style={[
              style.screen,
              { color: fg, fontSize: getFontSize(expr.length) },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.2}
          >
            {expr}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={style.sideBtn}
          activeOpacity={0.5}
          onPress={() => tap("⌫")}
          onLongPress={clearAll}
        >
          <Text style={[style.txt, { color: "gray" }]}>⌫</Text>
        </TouchableOpacity>
      </View>

      <View style={style.pad}>
        {KEYS.map((row, i) => (
          <View key={i} style={style.row}>
            {row.map((k) => (
              <TouchableOpacity
                activeOpacity={0.5}
                key={k}
                onPress={() => tap(k)}
                style={style.btn}
              >
                <Text
                  style={[
                    style.txt,
                    { color: fg },
                    OPS.includes(k) && { color: "gray" },
                  ]}
                >
                  {k}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const style = StyleSheet.create({
  body: {
    flex: 1,
    padding: 16,
  },
  displayRow: {
    flex: 0.32,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingBottom: 16,
  },
  displayBox: {
    flex: 1,
    justifyContent: "flex-end",
  },
  screen: {
    fontFamily: "monospace",
    fontWeight: "200",
    textAlign: "right",
    paddingLeft: 16,
    paddingRight: 16,
  },
  sideBtn: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  pad: {
    flex: 0.75,
  },
  row: {
    flex: 1,
    flexDirection: "row",
  },
  btn: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  txt: {
    fontFamily: "monospace",
    fontSize: 32,
    fontWeight: "300",
  },
});
