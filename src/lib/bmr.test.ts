import { describe, it, expect } from "vitest";
import {
  calculateBMR,
  calculateAge,
  calculateTDEE,
  calculateKcalPerMinute,
  calculateKcalBurned,
  calculateMinutesToBurn,
  calculateNetSurplus,
  isBelowSafeIntake,
} from "./bmr";

describe("calculateBMR", () => {
  it("男性: Mifflin-St Jeor式で算出", () => {
    // 10*68 + 6.25*172 - 5*35 + 5 = 680 + 1075 - 175 + 5 = 1585
    expect(calculateBMR({ sex: "male", weightKg: 68, heightCm: 172, age: 35 })).toBe(1585);
  });

  it("女性: Mifflin-St Jeor式で算出", () => {
    // 10*55 + 6.25*160 - 5*30 - 161 = 550 + 1000 - 150 - 161 = 1239
    expect(calculateBMR({ sex: "female", weightKg: 55, heightCm: 160, age: 30 })).toBe(1239);
  });

  it("other: 男女係数の中間値", () => {
    const base = 10 * 60 + 6.25 * 165 - 5 * 40;
    expect(calculateBMR({ sex: "other", weightKg: 60, heightCm: 165, age: 40 })).toBe(Math.round(base - 78));
  });
});

describe("calculateAge", () => {
  it("基準日から生年を引く", () => {
    expect(calculateAge(1990, new Date("2026-07-10"))).toBe(36);
  });
});

describe("calculateTDEE", () => {
  it("活動レベル係数を掛ける", () => {
    expect(calculateTDEE(1500, "sedentary")).toBe(1800);
    expect(calculateTDEE(1500, "light")).toBe(Math.round(1500 * 1.375));
    expect(calculateTDEE(1500, "moderate")).toBe(Math.round(1500 * 1.55));
    expect(calculateTDEE(1500, "active")).toBe(Math.round(1500 * 1.725));
  });
});

describe("METs計算", () => {
  it("kcal/min = METs × 3.5 × 体重 / 200", () => {
    expect(calculateKcalPerMinute(4.3, 68)).toBeCloseTo((4.3 * 3.5 * 68) / 200, 5);
  });

  it("calculateKcalBurnedは分数を掛けて丸める", () => {
    const perMin = calculateKcalPerMinute(7.0, 68);
    expect(calculateKcalBurned(7.0, 68, 30)).toBe(Math.round(perMin * 30));
  });

  it("calculateMinutesToBurnは切り上げ", () => {
    const perMin = calculateKcalPerMinute(4.3, 68);
    const target = perMin * 10 + 1; // 10分強かかる量
    expect(calculateMinutesToBurn(target, 4.3, 68)).toBe(Math.ceil(target / perMin));
  });

  it("METsが0以下ならminutesは0", () => {
    expect(calculateMinutesToBurn(100, 0, 68)).toBe(0);
  });
});

describe("calculateNetSurplus", () => {
  it("摂取がTDEEを超えた分だけを返す", () => {
    expect(calculateNetSurplus(2500, 2200)).toBe(300);
  });

  it("摂取がTDEE以下ならゼロ（マイナスにしない）", () => {
    expect(calculateNetSurplus(1800, 2200)).toBe(0);
  });
});

describe("isBelowSafeIntake", () => {
  it("目標摂取がBMR未満ならtrue", () => {
    expect(isBelowSafeIntake(1200, 1500)).toBe(true);
  });

  it("目標摂取がBMR以上ならfalse", () => {
    expect(isBelowSafeIntake(1600, 1500)).toBe(false);
  });
});
