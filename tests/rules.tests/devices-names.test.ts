import { describe, expect, it } from "vitest";
import { deviceFrom, deviceName } from "@/lib/devices/names";

const KHTML = "AppleWebKit/537.36 (KHTML, like Gecko)";

describe("deviceFrom", () => {
  it.each([
    ["phone-chrome", `Mozilla/5.0 (Linux; Android 10; K) ${KHTML} Chrome/143.0.0.0 Mobile Safari/537.36`],
    ["phone-samsung", `Mozilla/5.0 (Linux; Android 10; K) ${KHTML} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`],
    ["phone-opera", `Mozilla/5.0 (Linux; Android 10; K) ${KHTML} Chrome/140.0.0.0 Mobile Safari/537.36 OPR/90.0`],
    ["phone-safari", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1"],
    ["phone-chrome", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1"],
    ["tablet-chrome", `Mozilla/5.0 (Linux; Android 10; K) ${KHTML} Chrome/143.0.0.0 Safari/537.36`],
    ["computer-edge", `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${KHTML} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`],
    ["computer-firefox", "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0"],
    ["computer-other", "curl/8.5.0"],
  ])("answers %s", (code, userAgent) => {
    expect(deviceFrom(userAgent)).toBe(code);
  });

  it("answers nothing when the browser doesn't say what it is", () => {
    expect([deviceFrom(null), deviceFrom(undefined), deviceFrom("")]).toEqual([null, null, null]);
  });
});

describe("deviceName", () => {
  it("names the device in the reader's language", () => {
    expect(deviceName("phone-chrome", "en")).toBe("Phone, Chrome");
    expect(deviceName("phone-samsung", "en")).toBe("Phone, Samsung Internet");
    expect(deviceName("computer-other", "en")).toBe("Computer");
    expect(deviceName("phone-chrome", "am")).toBe("ስልክ, Chrome");
  });

  it("never shows words from an address it doesn't know", () => {
    for (const code of [null, undefined, "", "unknown", "Call 0911 now", "__proto__-x"]) expect(deviceName(code, "en")).toBe("A device");
    expect(deviceName("phone-toString", "en")).toBe("Phone");
  });
});
