import { afterEach, describe, expect, it } from "vitest";
import { absoluteUrl, jsonLd, siteUrl } from "../src/lib/seo";

const saved = process.env.APP_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = saved;
});

describe("seo helpers", () => {
  it("escapes JSON-LD so product text cannot break out of the script tag", () => {
    const out = jsonLd({ name: "</script><script>alert(1)</script> & co" });
    expect(out.includes("</script>")).toBe(false);
    expect(out.includes("<")).toBe(false);
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script> & co");
  });
  it("builds absolute URLs from APP_URL origin only", () => {
    process.env.APP_URL = "https://jeeva.example/some/path?x=1";
    expect(siteUrl()).toBe("https://jeeva.example");
    expect(absoluteUrl("/products/a")).toBe("https://jeeva.example/products/a");
    expect(absoluteUrl("sale")).toBe("https://jeeva.example/sale");
  });
  it("falls back safely when APP_URL is invalid", () => {
    process.env.APP_URL = "not a url";
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});
