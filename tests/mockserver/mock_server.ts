// mock-server.ts
import { Application, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { faker } from "https://cdn.skypack.dev/@faker-js/faker";

const app = new Application();
const router = new Router();

function generateProduct() {
    return {
      sku: `${faker.string.alphanumeric(4).toUpperCase()}-${faker.string.alphanumeric(3).toUpperCase()}`, // Format: XXXX_XXX
      model: faker.helpers.arrayElement([100, 200, 300, 400, 500, 600]), // From fixed number options
      price: faker.number.int({ min: 100, max: 10000 }),
      currency: faker.helpers.arrayElement(["USD", "CNY", "YEN"]),
      inventory: faker.number.int({ min: 10, max: 100 }),
    };
  }

// Profile
const profileHandler = (ctx: any) => {
  ctx.response.body = {
    code: 200,
    message: "Succeed",
    data: {
      username: faker.internet.userName(),
      linkedusername: faker.internet.userName(),
      firstjoined: faker.date.past().toISOString().split("T")[0],
      lastseen: faker.date.recent().toISOString().split("T")[0],
      level: faker.helpers.arrayElement(["Gold", "Silver", "Platinum"]),
      points: faker.number.int({ min: 0, max: 500 }).toString(),
      discount: faker.number.int({ min: 5, max: 50 }).toString(),
    },
  };
};

router.get("/api/profile/:userid", profileHandler);
router.post("/api/profile", async (ctx) => {
  await ctx.request.body({ type: "json" }).value;
  profileHandler(ctx);
});

// Products
const productsHandler = (ctx: any) => {
    const categories = Array.from({ length: 3 }, () => ({
      name: faker.commerce.department(),
      products: Array.from({ length: 3 }, () => ({
        //name: faker.commerce.productName(), // 默认方法
        // 替换成水果名称（确保大写且无空格）
        name: faker.helpers.arrayElement([
          'APPLE', 'ORANGE', 'BANANA', 'MANGO', 'GRAPE', 'KIWI', 'PEACH', 'PEAR', 'LEMON'
        ]),
        id: 'prod_'+faker.string.alphanumeric(4).toUpperCase(),
        variants: Array.from({ length: 2 }, generateProduct),
      })),
    }));
  
    console.log("categories", categories);

  ctx.response.body = {
    code: 200,
    message: "Succeed",
    data: { categories },
  };
};

router.get("/api/products", productsHandler);
router.post("/api/products", async (ctx) => {
  await ctx.request.body({ type: "json" }).value;
  productsHandler(ctx);
});

// Address
const addressHandler = (ctx: any) => {
  ctx.response.body = {
    code: 200,
    data: {
      name: faker.person.fullName(),
      address: faker.location.streetAddress(),
      city: faker.location.city(),
      state: faker.location.state(),
      postcode: faker.location.zipCode(),
      addresstemplate: faker.location.secondaryAddress(),
    },
  };
};

router.get("/api/address/:userid", addressHandler);
router.post("/api/address", async (ctx) => {
  await ctx.request.body({ type: "json" }).value;
  addressHandler(ctx);
});

app.use(router.routes());
app.use(router.allowedMethods());

console.log("✅ Mock server running at http://localhost:3000");
await app.listen({ port: 3000 });
