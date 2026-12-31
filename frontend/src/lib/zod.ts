import { z } from "zod";

// zod, hızlı ayrıştırıcı için `new Function` dener; CSP bunu engeller ve her form sayfasında ihlal kaydı düşer.
z.config({ jitless: true });

export { z };
