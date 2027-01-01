import { describe, expect, it } from "vitest";
import { diffPercent, mostlyTone, toneShare, type Pixels, toneSentence } from "./ton";

// 16x16 iki kare; beklenen değer OpenCV ile, motorun adımlarıyla üretildi
// (absdiff, RGB2GRAY, GaussianBlur 5x5, eşik 30).
const A = "40eae84ecbdd717bc3942ba7a4119896349b8a69a79985bcb28fd2b5a7c198ce8073e83a65d81b71a331816c5086585852d2cf5cb9c5757aaf8f3b989c248b953c8d8d6498957fb0a28dcca0a3c187c1826cd23c66c12178953b8d685e9457687d908a7e87867e717e805b75894e6c974f639c5c6a9175917c90c268a3c855a88b509e4265892f8d6e55b45583c34b92a95249a1594a896e4c74814f767e4b94633ea45143876574558bb3329cc72a888e3c674768503ea04b70d34aa9e948bcbe4c40b35b3e9787367aae306fa6347f6f3d863f516943783f679f2a78a63360765242417b3d469f507ebe67bbcd6fd1b8817ab28c6da6b54495d42079b92b5f6e604b289341169f452c8d554071713e4a8b3d309558418b7f787ca4b078b4c69cbca99bbf96a3d35ba2dc2980b339496b892227ca2a08bc52107f802447a73329ba4b26a8794075a77342cfa42ee1b86ed69070cf867cc46883b250718f624c699c324ac53a3cae5841727e4d40a45529b8622da6804d71a0813cbcb227c9c63ed65241c55b48996e516e835b5b9562689d667f996390875c9b6e639c577d9042967f3e94785e787d945a83c85085dd1fbe2425a9392e6d703d37a55a3ab67b74988fb47684d07064cd7b52be7d60a969778f5a81756b7d6694775cbd7557cd218d1b2b7f3142526a5e2ea17b47b090948d97d76b89dc776eb6995b92a75c8a90668870707c67776d777d608a805a90385e2b475a3b6946628d3c89a161989cad818de17281c68e757db96a4cca6455b0647485698163747d567f774f83754a57554662534f8046629d4178a762879ba18688c78c7ca1aa7652cb7122d76f32c7715da4797b7684854f8e8a2f928e1f747567776e6981566a8a426e8e4d818a76998390b07975c26f3fc76f1fc67b2ac78c4bbd996c969e8464a19636a3a0228c9b85888d817d687273446871367e7949ab7f5ad2764dd56734be6a27b0852ac2a63cd0b95db4b7807cb19f46b1ad3097a89290978c7e6f746c4464672e7c7238b37d44e0743bde642cbc6926aa8a27c2b035dac657c1c28084b9a449b7b431";
const B = "43d0a64db8a06a7a96833d887f2a7455445e45725d729b8ac1b8c9e5cbdfbfcbb97cba7a51994a4b753b4d54354a472f53bda45baa9d747a8c8a4b7a843a695b4b5d466e646d958cb1b5c1d0c8d1afc8aa77b66e559547527042585044574242758ba57b8597907775a169529560476e5d56516972638b958db3b5a1cab38aca8568b34d5b8d3865644b734065762f6d9b59a09f618fab775cb38b2ea28a2a7f6f525f6181587c9b65aaa06dc68f63c35e5aaa3063822f79595c8e358c97259dba478ab7577cb28452a9ad2d94ab307f7b5c68548754618e488b7c46a5634a9f4559883470704a875b7f9b4bb3a443c8cb5d6ebf6c6aa49b5986c44b6eb8526b7b6d674380543f71415f513d72404d6a44675a5a7e5b808c68a99477cc997cdcc17854b1845989a86761c5774fb3815f78856e417c60345f48483f42553455484e703e7b8352a7877bc287a2d488b3e0947d4889844d6a99774daaa14c9fb36b7aa685598c78586e596c5249754953625868507677639a7b8fb67dbbcc7fccd658773657794d4e7b854b7fbe5f80d6857cc39f7fa293958f71af8356b775509e6357805b60816c6c9d9076bcb37bc7c12a75393271504062895458c27862d99f7ac1b698a4abb4a288c5af64c8a54fb478489b4e4c93495d9f6c70ac9377b1a11d7a3f2a7250435a7c6346a68f4fb3b77197ca917fbb9b969494c0698dc64d8d95408d59418f44548f5b6a907a7290832c7e503a7657565d6a78477ca0497cc06863cc7f5abb6f83964cbe6c3cd55050ac416e6f417d515578586b7067726e6a4d7c7959767474656792565aa95852b16f4fae795ea457879529b77e11cb6328b35054874f696662645b7859577f57527973a77f7398937371a6724ba476468d8162797d867d579e8f28a7930fa98022a4694698665a80785b688d575494574aa06ad0a270b9ae7f7db58e449c94436a937b4784b3595eb6893598a61d85992494803ca47d4e978d5575a05a54a75d47b167e2b16ec8bb8480bd983e999f3e5b9b833e85c2495ebe863691ae1d79a4218e8937ab8748a197527ba85953ae5d44";
const OPENCV = 51.171875;

function rgba(hex: string): Pixels {
  const rgb = Uint8Array.from(hex.match(/../g)!.map((h) => parseInt(h, 16)));
  const data = new Uint8ClampedArray(16 * 16 * 4).fill(255);
  for (let i = 0; i < 256; i++) data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
  return { data, width: 16, height: 16 };
}

describe("renk tonunun payı", () => {
  it("piksel farkını motorla aynı ölçer", () => {
    expect(diffPercent(rgba(A), rgba(B))).toBeCloseTo(OPENCV, 5);
    expect(diffPercent(rgba(A), rgba(A))).toBe(0);
  });

  it("yalnız tonu kayan karede fark eşitlenince kaybolur", () => {
    const a = rgba(A);
    const shifted = { ...a, data: a.data.map((v, i) => (i % 4 === 3 ? 255 : v * 0.6 + 90)) };
    const share = toneShare(a, shifted, diffPercent(a, shifted))!;
    expect(share.raw).toBeGreaterThan(30);
    expect(share.equalized).toBeLessThan(1);
    expect(mostlyTone(share)).toBe(true);
  });

  it("en ve boyu alıcıdan okunan ImageData ile de çalışır", () => {
    class Browser {
      constructor(readonly data: Uint8ClampedArray) {}
      get width() {
        return 16;
      }
      get height() {
        return 16;
      }
    }
    const share = toneShare(new Browser(Uint8ClampedArray.from(rgba(A).data)), new Browser(Uint8ClampedArray.from(rgba(B).data)), OPENCV);
    expect(share?.equalized).toBeGreaterThanOrEqual(0);
  });

  it("hesap kaydı tutturamazsa susar", () => {
    expect(toneShare(rgba(A), rgba(B), OPENCV + 2)).toBeNull();
  });
});

describe("ton cümlesi", () => {
  const yuzde = (v: number) => `%${v.toFixed(1).replace(".", ",")}`;
  it("üç kaynakta hangi çifti anlattığını söyler, sıfırı yüzdeyle yazmaz (Avord)", () => {
    const text = toneSentence({ raw: 99.8, equalized: 0.01 }, "MapTiler", "IGN", 3, yuzde);
    expect(text).toContain("Puanı belirleyen çift MapTiler ile IGN: piksellerin %99,8 kadarı farklı");
    expect(text).toContain("farktan geriye bir şey kalmıyor");
    expect(text).not.toContain("%0,0");
  });
  it("iki kaynakta tek çift vardır; kalan fark yazılır (Volkel)", () => {
    const text = toneSentence({ raw: 92.1, equalized: 5.57 }, "Esri", "MapTiler", 2, yuzde);
    expect(text).toMatch(/^Esri ile MapTiler: /);
    expect(text).toContain("%5,6 fark kalıyor");
  });
  it("fark tonla kapanmıyorsa aynı görüntü demez", () => {
    expect(toneSentence({ raw: 91.7, equalized: 88.7 }, "Esri", "MapTiler", 2, yuzde)).toContain("Renk dışında da görünür bir ayrılık var");
  });
});
