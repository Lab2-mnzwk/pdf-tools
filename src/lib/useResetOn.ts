"use client";

import { useState } from "react";

/**
 * value が前回描画時から変わっていたら reset を呼ぶ。
 * React 公式の「props 変化時に state を調整する」パターン（描画中の setState）。
 */
export function useResetOn<T>(value: T, reset: () => void): void {
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    reset();
  }
}
