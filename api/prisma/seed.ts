import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
async function seed() {
  for (const code of ["V1", "V2"] as const) {
    await db.warehouse.upsert({ where: { code }, update: {}, create: { code } });
  }
  const models = [
    ["MM-MB01", "Mocha Brown", 140000, "V1"],
    ["MM-MG02", "Mist Gray", 160000, "V1"],
    ["MM-CA03", "Caramel", 140000, "V1"],
    ["MM-PB04", "Pearl Black", 130000, "V2"],
    ["MM-OG05", "Olive Green", 160000, "V2"],
  ] as const;
  for (const [sku, name, price, warehouse] of models) {
    const model = await db.lensModel.upsert({
      where: { sku }, update: {}, create: { sku, name, price, warehouse: { connect: { code: warehouse } } },
    });
    for (const power of [0, -1, -1.5, -2, -3, -4, -5, -6]) {
      await db.lensVariant.upsert({
        where: { modelId_power: { modelId: model.id, power } }, update: {},
        create: { modelId: model.id, power, quantity: 20 },
      });
    }
  }
  for (const [name, spec] of [["Khay đựng lens", "1 khay"], ["Dung dịch ngâm lens", "1 chai · 60 ml"]]) {
    if (!(await db.accessory.findFirst({ where: { name } }))) {
      await db.accessory.create({ data: { name, spec, quantity: 100 } });
    }
  }
  console.log("seeded");
}

seed().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
