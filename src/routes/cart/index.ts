
import { Composer} from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { addToCartCommand } from "./commands/add_to_cart.ts";
import { totalCommand } from "./commands/total.ts";


export const cartCommands = new Composer();
cartCommands.use(addToCartCommand);
cartCommands.use(totalCommand);
