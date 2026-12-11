/**
 * Idempotent starter catalog for master_foods and master_exercises.
 *
 * Foods are per 100 g, or per 100 ml when the unit is ml (density near water).
 * Staple values follow USDA FoodData Central. Whey protein isolate is the
 * unflavored composition used by this seed: 90 g protein, 1 g carbohydrate,
 * 0.5 g fat, 369 kcal per 100 g.
 *
 * Re-runs upsert on slug, so the same 250 foods and 150 exercises are updated
 * in place. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY unless --dry-run.
 *
 *   pnpm --filter @ironmacro/db seed:starter
 *   pnpm --filter @ironmacro/db seed:starter -- --dry-run
 */

import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

import { upsertMasterRows } from "./scripts/batch-insert.ts";
import type { MasterExerciseRow, MasterFoodRow } from "./scripts/transform.ts";

type Unit = "g" | "ml";
type Mechanic = "compound" | "isolation";

/** slug, name, unit, kcal, protein, carbs, fat, fiber, sugar, sodium. Amounts per 100 g or 100 ml. */
type FoodSource = readonly [
  string,
  string,
  Unit,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** slug, name, equipment, mechanic, pattern, target muscle, unilateral. */
type ExerciseSource = readonly [string, string, string, Mechanic, string, string, 0 | 1];

const FOODS: readonly FoodSource[] = [
  ["rolled-oats", "Rolled oats", "g", 389, 16.89, 66.27, 6.9, 10.6, 0.99, 2],
  ["steel-cut-oats", "Steel-cut oats", "g", 379, 13.15, 67.7, 6.52, 10.1, 0.8, 4],
  ["oat-bran", "Oat bran", "g", 246, 17.3, 66.22, 7.03, 15.4, 1.45, 4],
  ["white-rice", "White rice", "g", 365, 7.13, 79.95, 0.66, 1.3, 0.12, 5],
  ["brown-rice", "Brown rice", "g", 367, 7.54, 76.25, 3.2, 3.6, 0.66, 5],
  ["basmati-rice", "Basmati rice", "g", 356, 7.4, 78.2, 0.6, 1.3, 0.1, 4],
  ["jasmine-rice", "Jasmine rice", "g", 356, 6.7, 79, 0.5, 0.6, 0.1, 1],
  ["wild-rice", "Wild rice", "g", 357, 14.73, 74.9, 1.08, 6.2, 2.5, 7],
  ["quinoa", "Quinoa", "g", 368, 14.12, 64.16, 6.07, 7, 2.5, 5],
  ["pearl-barley", "Pearl barley", "g", 352, 9.91, 77.72, 1.16, 15.6, 0.8, 9],
  ["bulgur", "Bulgur", "g", 342, 12.29, 75.87, 1.33, 12.5, 0.41, 17],
  ["couscous", "Couscous", "g", 376, 12.76, 77.43, 0.64, 5, 0.4, 10],
  ["farro", "Farro", "g", 340, 14, 67, 2.5, 7, 2, 5],
  ["millet", "Millet", "g", 378, 11.02, 72.85, 4.22, 8.5, 1.5, 5],
  ["buckwheat-groats", "Buckwheat groats", "g", 343, 13.25, 71.5, 3.4, 10, 2, 1],
  ["amaranth", "Amaranth", "g", 371, 13.56, 65.25, 7.02, 6.7, 1.69, 4],
  ["cornmeal", "Cornmeal", "g", 370, 7.11, 79.45, 1.75, 3.9, 0.64, 7],
  ["popcorn-kernels", "Popcorn kernels", "g", 375, 11, 74, 4.5, 14.5, 0.9, 7],
  ["whole-wheat-flour", "Whole-wheat flour", "g", 340, 13.21, 71.97, 2.5, 10.7, 0.41, 2],
  ["all-purpose-flour", "All-purpose flour", "g", 364, 10.33, 76.31, 0.98, 2.7, 0.27, 2],
  ["bread-flour", "Bread flour", "g", 361, 12, 73.5, 1.2, 2.4, 0.3, 2],
  ["rye-flour", "Rye flour", "g", 325, 10.88, 68.63, 1.52, 14.6, 1, 2],
  ["spelt", "Spelt", "g", 338, 14.57, 70.19, 2.43, 10.7, 6.84, 8],
  ["sorghum", "Sorghum", "g", 329, 10.62, 72.09, 3.46, 6.7, 2.5, 2],
  ["spaghetti", "Spaghetti", "g", 371, 13.04, 74.67, 1.51, 3.2, 2.67, 6],
  ["penne", "Penne", "g", 371, 13, 75, 1.5, 3.2, 2.7, 6],
  ["whole-wheat-pasta", "Whole-wheat pasta", "g", 348, 14.63, 73.37, 2.93, 9.2, 2.7, 8],
  ["rice-noodles", "Rice noodles", "g", 364, 3.4, 80.18, 0.56, 1.6, 0.1, 19],
  ["soba-noodles", "Soba noodles", "g", 336, 14.38, 74.62, 0.71, 8, 0.5, 60],
  ["egg-noodles", "Egg noodles", "g", 384, 14.16, 71.27, 4.44, 3.3, 1.2, 21],
  ["sourdough-bread", "Sourdough bread", "g", 272, 10.8, 51.9, 2.4, 2.4, 2.2, 602],
  ["whole-wheat-bread", "Whole-wheat bread", "g", 247, 12.45, 41.3, 3.5, 6, 4.3, 450],
  ["rye-bread", "Rye bread", "g", 259, 8.5, 48.3, 3.3, 5.8, 3.9, 603],
  ["pita-bread", "Pita bread", "g", 275, 9.1, 55.7, 1.2, 2.2, 1.3, 536],
  ["corn-tortilla", "Corn tortilla", "g", 218, 5.7, 44.6, 2.9, 6.3, 0.9, 45],
  ["plain-bagel", "Plain bagel", "g", 257, 10.1, 50.5, 1.6, 2.3, 5.1, 440],
  ["potato", "Potato", "g", 77, 2.05, 17.49, 0.09, 2.1, 0.82, 6],
  ["sweet-potato", "Sweet potato", "g", 86, 1.57, 20.12, 0.05, 3, 4.18, 55],
  ["yam", "Yam", "g", 118, 1.53, 27.88, 0.17, 4.1, 0.5, 9],
  ["cassava", "Cassava", "g", 160, 1.36, 38.06, 0.28, 1.8, 1.7, 14],
  ["plantain", "Plantain", "g", 122, 1.3, 31.89, 0.37, 2.3, 15, 4],
  ["taro", "Taro", "g", 112, 1.5, 26.46, 0.2, 4.1, 0.4, 11],
  ["whole-milk", "Whole milk", "ml", 61, 3.15, 4.8, 3.25, 0, 4.8, 43],
  ["reduced-fat-milk", "Reduced-fat milk", "ml", 50, 3.3, 4.8, 1.98, 0, 4.8, 44],
  ["skim-milk", "Skim milk", "ml", 34, 3.37, 4.96, 0.08, 0, 4.96, 42],
  ["buttermilk", "Buttermilk", "ml", 40, 3.31, 4.79, 0.88, 0, 4.79, 105],
  ["greek-yogurt", "Greek yogurt", "g", 59, 10.19, 3.6, 0.39, 0, 3.24, 36],
  ["whole-milk-greek-yogurt", "Whole-milk Greek yogurt", "g", 97, 9, 3.98, 5, 0, 3.56, 35],
  ["plain-yogurt", "Plain yogurt", "g", 61, 3.47, 4.66, 3.25, 0, 4.66, 46],
  ["skyr", "Skyr", "g", 63, 11, 4, 0.2, 0, 4, 40],
  ["kefir", "Kefir", "ml", 52, 3.3, 4.5, 2, 0, 4.5, 40],
  ["cottage-cheese", "Cottage cheese", "g", 98, 11.12, 3.38, 4.3, 0, 2.67, 364],
  ["ricotta", "Ricotta", "g", 174, 11.26, 3.04, 12.98, 0, 0.27, 84],
  ["cheddar", "Cheddar", "g", 403, 24.9, 1.28, 33.14, 0, 0.52, 621],
  ["mozzarella", "Mozzarella", "g", 280, 27.5, 3.1, 17, 0, 1, 627],
  ["parmesan", "Parmesan", "g", 431, 38.46, 4.06, 28.61, 0, 0.9, 1529],
  ["feta", "Feta", "g", 264, 14.21, 4.09, 21.28, 0, 4.09, 1116],
  ["cream-cheese", "Cream cheese", "g", 342, 6.15, 4.07, 34.24, 0, 3.76, 321],
  ["whole-egg", "Whole egg", "g", 143, 12.56, 0.72, 9.51, 0, 0.37, 142],
  ["egg-white", "Egg white", "g", 52, 10.9, 0.73, 0.17, 0, 0.71, 166],
  ["egg-yolk", "Egg yolk", "g", 322, 15.86, 3.59, 26.54, 0, 0.56, 48],
  ["dried-egg-white", "Dried egg white", "g", 382, 81.1, 7.8, 0, 0, 0, 1230],
  ["chicken-breast", "Chicken breast", "g", 120, 22.5, 0, 2.62, 0, 0, 45],
  ["chicken-thigh", "Chicken thigh", "g", 177, 19.1, 0, 10.9, 0, 0, 84],
  ["chicken-drumstick", "Chicken drumstick", "g", 172, 18.1, 0, 10.8, 0, 0, 88],
  ["chicken-wing", "Chicken wing", "g", 203, 18.3, 0, 14.3, 0, 0, 73],
  ["ground-turkey", "Ground turkey", "g", 148, 19.6, 0, 7.7, 0, 0, 86],
  ["turkey-breast", "Turkey breast", "g", 114, 23.7, 0, 1.5, 0, 0, 49],
  ["ground-chicken", "Ground chicken", "g", 143, 17.4, 0, 8.1, 0, 0, 75],
  ["chicken-liver", "Chicken liver", "g", 119, 16.92, 0.73, 4.83, 0, 0, 71],
  ["duck-breast", "Duck breast", "g", 132, 19.4, 0, 5.95, 0, 0, 74],
  ["turkey-thigh", "Turkey thigh", "g", 144, 19.5, 0, 7.1, 0, 0, 80],
  ["ground-turkey-breast", "Ground turkey breast", "g", 117, 24.6, 0, 1.6, 0, 0, 62],
  ["beef-sirloin", "Beef sirloin", "g", 183, 21.2, 0, 10.6, 0, 0, 54],
  ["ground-beef-95", "Ground beef, 95% lean", "g", 137, 21.4, 0, 5, 0, 0, 66],
  ["ground-beef-90", "Ground beef, 90% lean", "g", 176, 20, 0, 10, 0, 0, 66],
  ["beef-tenderloin", "Beef tenderloin", "g", 179, 21.5, 0, 10.1, 0, 0, 54],
  ["beef-brisket", "Beef brisket", "g", 246, 17.4, 0, 19.4, 0, 0, 63],
  ["beef-liver", "Beef liver", "g", 135, 20.36, 3.89, 3.63, 0, 0, 69],
  ["pork-tenderloin", "Pork tenderloin", "g", 143, 21.1, 0, 5.9, 0, 0, 53],
  ["pork-loin", "Pork loin", "g", 172, 20.7, 0, 9.4, 0, 0, 55],
  ["ground-pork", "Ground pork", "g", 263, 16.9, 0, 21.2, 0, 0, 64],
  ["pork-chop", "Pork chop", "g", 170, 20.9, 0, 9.1, 0, 0, 57],
  ["bacon", "Bacon", "g", 417, 12.62, 1.35, 39.7, 0, 0, 1717],
  ["ham", "Ham", "g", 145, 20.9, 1.5, 5.5, 0, 0, 1203],
  ["lamb-leg", "Lamb leg", "g", 178, 20.5, 0, 10.2, 0, 0, 65],
  ["ground-lamb", "Ground lamb", "g", 282, 16.6, 0, 23.4, 0, 0, 65],
  ["lamb-chop", "Lamb chop", "g", 234, 18.3, 0, 17.5, 0, 0, 65],
  ["bison", "Bison", "g", 146, 20.2, 0, 7.2, 0, 0, 70],
  ["venison", "Venison", "g", 120, 22.9, 0, 2.4, 0, 0, 51],
  ["salmon", "Salmon", "g", 208, 20.42, 0, 13.42, 0, 0, 59],
  ["tuna", "Tuna", "g", 109, 24.4, 0, 0.49, 0, 0, 45],
  ["cod", "Cod", "g", 82, 17.81, 0, 0.67, 0, 0, 54],
  ["tilapia", "Tilapia", "g", 96, 20.08, 0, 1.7, 0, 0, 52],
  ["sardines", "Sardines", "g", 208, 24.62, 0, 11.45, 0, 0, 307],
  ["mackerel", "Mackerel", "g", 205, 18.6, 0, 13.89, 0, 0, 90],
  ["trout", "Trout", "g", 141, 19.9, 0, 6.2, 0, 0, 52],
  ["halibut", "Halibut", "g", 111, 20.7, 0, 2.3, 0, 0, 68],
  ["shrimp", "Shrimp", "g", 99, 24, 0.2, 0.28, 0, 0, 111],
  ["scallops", "Scallops", "g", 88, 16.8, 3.2, 0.8, 0, 0, 392],
  ["crab", "Crab", "g", 87, 18.1, 0, 1.1, 0, 0, 293],
  ["lobster", "Lobster", "g", 89, 18.8, 0.5, 0.9, 0, 0, 296],
  ["mussels", "Mussels", "g", 86, 11.9, 3.69, 2.24, 0, 0, 286],
  ["oysters", "Oysters", "g", 68, 7, 3.9, 2.5, 0, 0, 106],
  ["anchovies", "Anchovies", "g", 131, 20.35, 0, 4.84, 0, 0, 104],
  ["herring", "Herring", "g", 158, 17.96, 0, 9.04, 0, 0, 90],
  ["lentils", "Lentils", "g", 352, 24.63, 63.35, 1.06, 10.7, 2.03, 6],
  ["red-lentils", "Red lentils", "g", 345, 25.4, 60, 1.1, 10.8, 2, 6],
  ["chickpeas", "Chickpeas", "g", 364, 19.3, 60.65, 6.04, 17.4, 10.7, 24],
  ["black-beans", "Black beans", "g", 341, 21.6, 62.36, 1.42, 15.5, 2.12, 5],
  ["kidney-beans", "Kidney beans", "g", 333, 23.58, 60.01, 0.83, 15.2, 2.23, 12],
  ["pinto-beans", "Pinto beans", "g", 347, 21.42, 62.55, 1.23, 15.5, 2.11, 12],
  ["navy-beans", "Navy beans", "g", 337, 22.33, 60.75, 1.5, 15.3, 3.88, 5],
  ["cannellini-beans", "Cannellini beans", "g", 333, 23.4, 60.1, 0.9, 15.2, 2.2, 16],
  ["edamame", "Edamame", "g", 121, 11.9, 8.9, 5.2, 5.2, 2.2, 6],
  ["firm-tofu", "Firm tofu", "g", 144, 17.3, 2.8, 8.7, 2.3, 0.5, 14],
  ["tempeh", "Tempeh", "g", 192, 20.3, 7.6, 10.8, 4.4, 2.2, 9],
  ["green-peas", "Green peas", "g", 81, 5.42, 14.45, 0.4, 5.7, 5.67, 5],
  ["split-peas", "Split peas", "g", 341, 24.55, 60.37, 1.16, 25.5, 8, 15],
  ["black-eyed-peas", "Black-eyed peas", "g", 336, 23.5, 60.3, 1.3, 10.6, 6.9, 16],
  ["chia-seeds", "Chia seeds", "g", 486, 16.54, 42.12, 30.74, 34.4, 0, 16],
  ["flax-seeds", "Flax seeds", "g", 534, 18.29, 28.88, 42.16, 27.3, 1.55, 30],
  ["hemp-seeds", "Hemp seeds", "g", 553, 31.56, 8.67, 48.75, 4, 1.5, 5],
  ["pumpkin-seeds", "Pumpkin seeds", "g", 559, 30.23, 10.71, 49.05, 6, 1.4, 7],
  ["sunflower-seeds", "Sunflower seeds", "g", 584, 20.78, 20, 51.46, 8.6, 2.62, 9],
  ["sesame-seeds", "Sesame seeds", "g", 573, 17.73, 23.45, 49.67, 11.8, 0.3, 11],
  ["almonds", "Almonds", "g", 579, 21.15, 21.55, 49.93, 12.5, 4.35, 1],
  ["walnuts", "Walnuts", "g", 654, 15.23, 13.71, 65.21, 6.7, 2.61, 2],
  ["pecans", "Pecans", "g", 691, 9.17, 13.86, 71.97, 9.6, 3.97, 0],
  ["cashews", "Cashews", "g", 553, 18.22, 30.19, 43.85, 3.3, 5.91, 12],
  ["pistachios", "Pistachios", "g", 560, 20.16, 27.17, 45.32, 10.6, 7.66, 1],
  ["peanuts", "Peanuts", "g", 567, 25.8, 16.13, 49.24, 8.5, 4.72, 18],
  ["peanut-butter", "Peanut butter", "g", 588, 25.09, 20, 50, 6, 9.22, 426],
  ["almond-butter", "Almond butter", "g", 614, 20.96, 18.82, 55.5, 10.3, 4.4, 7],
  ["hazelnuts", "Hazelnuts", "g", 628, 14.95, 16.7, 60.75, 9.7, 4.34, 0],
  ["brazil-nuts", "Brazil nuts", "g", 659, 14.32, 11.74, 67.1, 7.5, 2.33, 3],
  ["macadamia-nuts", "Macadamia nuts", "g", 718, 7.91, 13.82, 75.77, 8.6, 4.57, 5],
  ["pine-nuts", "Pine nuts", "g", 673, 13.69, 13.08, 68.37, 3.7, 3.59, 2],
  ["olive-oil", "Olive oil", "g", 884, 0, 0, 100, 0, 0, 2],
  ["avocado-oil", "Avocado oil", "g", 884, 0, 0, 100, 0, 0, 0],
  ["coconut-oil", "Coconut oil", "g", 892, 0, 0, 99.06, 0, 0, 0],
  ["canola-oil", "Canola oil", "g", 884, 0, 0, 100, 0, 0, 0],
  ["sesame-oil", "Sesame oil", "g", 884, 0, 0, 100, 0, 0, 0],
  ["butter", "Butter", "g", 717, 0.85, 0.06, 81.11, 0, 0.06, 643],
  ["ghee", "Ghee", "g", 876, 0.28, 0, 99.48, 0, 0, 2],
  ["lard", "Lard", "g", 902, 0, 0, 100, 0, 0, 0],
  ["broccoli", "Broccoli", "g", 34, 2.82, 6.64, 0.37, 2.6, 1.7, 33],
  ["spinach", "Spinach", "g", 23, 2.86, 3.63, 0.39, 2.2, 0.42, 79],
  ["kale", "Kale", "g", 35, 2.92, 4.42, 1.49, 4.1, 0.8, 53],
  ["romaine", "Romaine lettuce", "g", 17, 1.24, 3.29, 0.3, 2.1, 1.19, 8],
  ["arugula", "Arugula", "g", 25, 2.58, 3.65, 0.66, 1.6, 2.05, 27],
  ["green-cabbage", "Green cabbage", "g", 25, 1.28, 5.8, 0.1, 2.5, 3.2, 18],
  ["red-cabbage", "Red cabbage", "g", 31, 1.43, 7.37, 0.16, 2.1, 3.83, 27],
  ["cauliflower", "Cauliflower", "g", 25, 1.92, 4.97, 0.28, 2, 1.91, 30],
  ["brussels-sprouts", "Brussels sprouts", "g", 43, 3.38, 8.95, 0.3, 3.8, 2.2, 25],
  ["asparagus", "Asparagus", "g", 20, 2.2, 3.88, 0.12, 2.1, 1.88, 2],
  ["green-beans", "Green beans", "g", 31, 1.83, 6.97, 0.22, 2.7, 3.26, 6],
  ["zucchini", "Zucchini", "g", 17, 1.21, 3.11, 0.32, 1, 2.5, 8],
  ["cucumber", "Cucumber", "g", 15, 0.65, 3.63, 0.11, 0.5, 1.67, 2],
  ["celery", "Celery", "g", 14, 0.69, 2.97, 0.17, 1.6, 1.34, 80],
  ["carrot", "Carrot", "g", 41, 0.93, 9.58, 0.24, 2.8, 4.74, 69],
  ["beet", "Beet", "g", 43, 1.61, 9.56, 0.17, 2.8, 6.76, 78],
  ["bell-pepper", "Bell pepper", "g", 26, 0.86, 6.03, 0.17, 1.7, 4.2, 2],
  ["tomato", "Tomato", "g", 18, 0.88, 3.89, 0.2, 1.2, 2.63, 5],
  ["yellow-onion", "Yellow onion", "g", 40, 1.1, 9.34, 0.1, 1.7, 4.24, 4],
  ["red-onion", "Red onion", "g", 40, 1.1, 9.34, 0.1, 1.7, 4.24, 4],
  ["garlic", "Garlic", "g", 149, 6.36, 33.06, 0.5, 2.1, 1, 17],
  ["ginger", "Ginger", "g", 80, 1.82, 17.77, 0.75, 2, 1.7, 13],
  ["white-mushroom", "White mushroom", "g", 22, 3.09, 3.26, 0.34, 1, 1.98, 5],
  ["eggplant", "Eggplant", "g", 25, 0.98, 5.88, 0.18, 3, 3.53, 2],
  ["okra", "Okra", "g", 33, 1.93, 7.45, 0.19, 3.2, 1.48, 7],
  ["artichoke", "Artichoke", "g", 47, 3.27, 10.51, 0.15, 5.4, 0.99, 94],
  ["leek", "Leek", "g", 61, 1.5, 14.15, 0.3, 1.8, 3.9, 20],
  ["fennel", "Fennel", "g", 31, 1.24, 7.3, 0.2, 3.1, 3.93, 52],
  ["radish", "Radish", "g", 16, 0.68, 3.4, 0.1, 1.6, 1.86, 39],
  ["turnip", "Turnip", "g", 28, 0.9, 6.43, 0.1, 1.8, 3.8, 67],
  ["parsnip", "Parsnip", "g", 75, 1.2, 17.99, 0.3, 4.9, 4.8, 10],
  ["sweet-corn", "Sweet corn", "g", 86, 3.27, 18.7, 1.35, 2, 6.26, 15],
  ["iceberg-lettuce", "Iceberg lettuce", "g", 14, 0.9, 2.97, 0.14, 1.2, 1.97, 10],
  ["swiss-chard", "Swiss chard", "g", 19, 1.8, 3.74, 0.2, 1.6, 1.1, 213],
  ["bok-choy", "Bok choy", "g", 13, 1.5, 2.18, 0.2, 1, 1.18, 65],
  ["collard-greens", "Collard greens", "g", 32, 3.02, 5.42, 0.61, 4, 0.46, 20],
  ["mustard-greens", "Mustard greens", "g", 27, 2.86, 4.67, 0.42, 3.2, 1.32, 20],
  ["butternut-squash", "Butternut squash", "g", 45, 1, 11.69, 0.1, 2, 2.2, 4],
  ["acorn-squash", "Acorn squash", "g", 40, 0.8, 10.42, 0.1, 1.5, 2.2, 3],
  ["pumpkin", "Pumpkin", "g", 26, 1, 6.5, 0.1, 0.5, 2.76, 1],
  ["spaghetti-squash", "Spaghetti squash", "g", 31, 0.64, 6.91, 0.57, 1.5, 2.76, 17],
  ["jalapeno", "Jalapeño", "g", 29, 0.91, 6.5, 0.37, 2.8, 4.12, 3],
  ["avocado", "Avocado", "g", 160, 2, 8.53, 14.66, 6.7, 0.66, 7],
  ["nori", "Nori", "g", 35, 5.81, 5.11, 0.28, 0.3, 0.49, 48],
  ["sauerkraut", "Sauerkraut", "g", 19, 0.91, 4.28, 0.14, 2.9, 1.78, 661],
  ["kimchi", "Kimchi", "g", 15, 1.1, 2.4, 0.5, 1.6, 1.1, 498],
  ["snap-peas", "Snap peas", "g", 42, 2.8, 7.55, 0.2, 2.6, 4, 4],
  ["daikon", "Daikon", "g", 18, 0.6, 4.1, 0.1, 1.6, 2.5, 21],
  ["banana", "Banana", "g", 89, 1.09, 22.84, 0.33, 2.6, 12.23, 1],
  ["apple", "Apple", "g", 52, 0.26, 13.81, 0.17, 2.4, 10.39, 1],
  ["orange", "Orange", "g", 47, 0.94, 11.75, 0.12, 2.4, 9.35, 0],
  ["blueberries", "Blueberries", "g", 57, 0.74, 14.49, 0.33, 2.4, 9.96, 1],
  ["strawberries", "Strawberries", "g", 32, 0.67, 7.68, 0.3, 2, 4.89, 1],
  ["raspberries", "Raspberries", "g", 52, 1.2, 11.94, 0.65, 6.5, 4.42, 1],
  ["blackberries", "Blackberries", "g", 43, 1.39, 9.61, 0.49, 5.3, 4.88, 1],
  ["grapes", "Grapes", "g", 69, 0.72, 18.1, 0.16, 0.9, 15.48, 2],
  ["watermelon", "Watermelon", "g", 30, 0.61, 7.55, 0.15, 0.4, 6.2, 1],
  ["cantaloupe", "Cantaloupe", "g", 34, 0.84, 8.16, 0.19, 0.9, 7.86, 16],
  ["honeydew", "Honeydew", "g", 36, 0.54, 9.09, 0.14, 0.8, 8.12, 18],
  ["pineapple", "Pineapple", "g", 50, 0.54, 13.12, 0.12, 1.4, 9.85, 1],
  ["mango", "Mango", "g", 60, 0.82, 14.98, 0.38, 1.6, 13.66, 1],
  ["papaya", "Papaya", "g", 43, 0.47, 10.82, 0.26, 1.7, 7.82, 8],
  ["kiwi", "Kiwi", "g", 61, 1.14, 14.66, 0.52, 3, 8.99, 3],
  ["pear", "Pear", "g", 57, 0.36, 15.23, 0.14, 3.1, 9.75, 1],
  ["peach", "Peach", "g", 39, 0.91, 9.54, 0.25, 1.5, 8.39, 0],
  ["plum", "Plum", "g", 46, 0.7, 11.42, 0.28, 1.4, 9.92, 0],
  ["apricot", "Apricot", "g", 48, 1.4, 11.12, 0.39, 2, 9.24, 1],
  ["cherries", "Cherries", "g", 63, 1.06, 16.01, 0.2, 2.1, 12.82, 0],
  ["grapefruit", "Grapefruit", "g", 42, 0.77, 10.66, 0.14, 1.6, 6.89, 0],
  ["lemon", "Lemon", "g", 29, 1.1, 9.32, 0.3, 2.8, 2.5, 2],
  ["lime", "Lime", "g", 30, 0.7, 10.54, 0.2, 2.8, 1.69, 2],
  ["pomegranate", "Pomegranate", "g", 83, 1.67, 18.7, 1.17, 4, 13.67, 3],
  ["dates", "Dates", "g", 282, 2.45, 75.03, 0.39, 8, 63.35, 2],
  ["figs", "Figs", "g", 74, 0.75, 19.18, 0.3, 2.9, 16.26, 1],
  ["raisins", "Raisins", "g", 299, 3.07, 79.18, 0.46, 3.7, 59.19, 11],
  ["prunes", "Prunes", "g", 240, 2.18, 63.88, 0.38, 7.1, 38.13, 2],
  ["cranberries", "Cranberries", "g", 46, 0.46, 12.2, 0.13, 4.6, 4.04, 2],
  ["coconut", "Coconut", "g", 354, 3.33, 15.23, 33.49, 9, 6.23, 20],
  ["passion-fruit", "Passion fruit", "g", 97, 2.2, 23.38, 0.7, 10.4, 11.2, 28],
  ["guava", "Guava", "g", 68, 2.55, 14.32, 0.95, 5.4, 8.92, 2],
  ["whey-isolate", "Whey protein isolate", "g", 369, 90, 1, 0.5, 0, 0, 180],
  ["cocoa-powder", "Cocoa powder", "g", 228, 19.6, 57.9, 13.7, 37, 1.75, 21],
  ["honey", "Honey", "g", 304, 0.3, 82.4, 0, 0.2, 82.12, 4],
  ["maple-syrup", "Maple syrup", "g", 260, 0, 67, 0.1, 0, 60.5, 12],
  ["molasses", "Molasses", "g", 290, 0, 74.73, 0.1, 0, 74.72, 37],
  ["white-sugar", "White sugar", "g", 387, 0, 99.98, 0, 0, 99.8, 1],
  ["brown-sugar", "Brown sugar", "g", 380, 0.12, 98.09, 0, 0, 97.02, 28],
  ["chicken-broth", "Chicken broth", "ml", 6, 0.8, 0.4, 0.2, 0, 0.2, 343],
  ["beef-broth", "Beef broth", "ml", 6, 1, 0.1, 0.2, 0, 0, 326],
  ["tomato-paste", "Tomato paste", "g", 82, 4.32, 18.91, 0.47, 4.1, 12.18, 59],
  ["salsa", "Salsa", "g", 36, 1.5, 7, 0.2, 1.5, 4, 430],
  ["hummus", "Hummus", "g", 166, 7.9, 14.29, 9.6, 6, 0.3, 379],
  ["nutritional-yeast", "Nutritional yeast", "g", 325, 50, 30, 5, 20, 0, 50],
  ["spirulina", "Spirulina", "g", 290, 57.47, 23.9, 7.72, 3.6, 3.1, 1048],
  ["seitan", "Seitan", "g", 370, 75, 14, 1.9, 0.6, 0, 29],
  ["soy-milk", "Soy milk", "ml", 43, 3.3, 4.9, 1.5, 0.4, 2.5, 47],
  ["almond-milk", "Almond milk", "ml", 15, 0.59, 0.58, 1.1, 0.4, 0, 72],
  ["oat-milk", "Oat milk", "ml", 48, 1, 7.2, 1.5, 0.8, 3.3, 42],
  ["tuna-canned-water", "Tuna, canned in water", "g", 116, 25.51, 0, 0.82, 0, 0, 338],
  ["black-olives", "Black olives", "g", 116, 0.84, 6.04, 10.9, 1.6, 0, 735],
  ["green-olives", "Green olives", "g", 145, 1.03, 3.84, 15.32, 3.3, 0.54, 1556],
  ["miso", "Miso", "g", 199, 12.79, 26.47, 6.01, 5.4, 6.2, 3728],
  ["tahini", "Tahini", "g", 595, 17, 21.19, 53.76, 9.3, 0.49, 115],
  ["applesauce", "Applesauce", "g", 68, 0.2, 17.5, 0.1, 1.2, 15.3, 2],
];

const EXERCISES: readonly ExerciseSource[] = [
  ["back-squat", "Barbell Back Squat", "Barbell", "compound", "squat", "quadriceps", 0],
  ["front-squat", "Barbell Front Squat", "Barbell", "compound", "squat", "quadriceps", 0],
  ["overhead-squat", "Barbell Overhead Squat", "Barbell", "compound", "squat", "quadriceps", 0],
  ["pause-squat", "Barbell Pause Squat", "Barbell", "compound", "squat", "quadriceps", 0],
  ["bench-press", "Barbell Bench Press", "Barbell", "compound", "push", "chest", 0],
  ["close-grip-bench", "Barbell Close-Grip Bench Press", "Barbell", "compound", "push", "triceps", 0],
  ["incline-bench", "Barbell Incline Bench Press", "Barbell", "compound", "push", "chest", 0],
  ["decline-bench", "Barbell Decline Bench Press", "Barbell", "compound", "push", "chest", 0],
  ["overhead-press", "Barbell Overhead Press", "Barbell", "compound", "push", "deltoids", 0],
  ["push-press", "Barbell Push Press", "Barbell", "compound", "push", "deltoids", 0],
  ["bent-over-row", "Barbell Bent-Over Row", "Barbell", "compound", "pull", "lats", 0],
  ["pendlay-row", "Barbell Pendlay Row", "Barbell", "compound", "pull", "lats", 0],
  ["deadlift", "Barbell Deadlift", "Barbell", "compound", "hinge", "hamstrings", 0],
  ["romanian-deadlift", "Barbell Romanian Deadlift", "Barbell", "compound", "hinge", "hamstrings", 0],
  ["sumo-deadlift", "Barbell Sumo Deadlift", "Barbell", "compound", "hinge", "glutes", 0],
  ["deficit-deadlift", "Barbell Deficit Deadlift", "Barbell", "compound", "hinge", "hamstrings", 0],
  ["hip-thrust", "Barbell Hip Thrust", "Barbell", "compound", "hinge", "glutes", 0],
  ["good-morning", "Barbell Good Morning", "Barbell", "compound", "hinge", "hamstrings", 0],
  ["barbell-curl", "Barbell Curl", "Barbell", "isolation", "isolation", "biceps", 0],
  ["skull-crusher", "Barbell Skull Crusher", "Barbell", "isolation", "isolation", "triceps", 0],
  ["upright-row", "Barbell Upright Row", "Barbell", "compound", "pull", "trapezius", 0],
  ["shrug", "Barbell Shrug", "Barbell", "isolation", "isolation", "trapezius", 0],
  ["standing-calf-raise", "Barbell Standing Calf Raise", "Barbell", "isolation", "isolation", "calves", 0],
  ["barbell-lunge", "Barbell Lunge", "Barbell", "compound", "squat", "quadriceps", 1],
  ["bulgarian-split-squat", "Barbell Bulgarian Split Squat", "Barbell", "compound", "squat", "quadriceps", 1],
  ["floor-press", "Barbell Floor Press", "Barbell", "compound", "push", "chest", 0],
  ["reverse-curl", "Barbell Reverse Curl", "Barbell", "isolation", "isolation", "forearms", 0],
  ["pullover", "Barbell Pullover", "Barbell", "compound", "pull", "lats", 0],
  ["zercher-squat", "Barbell Zercher Squat", "Barbell", "compound", "squat", "quadriceps", 0],
  ["rollout", "Barbell Rollout", "Barbell", "isolation", "core", "abs", 0],
  ["incline-db-bench", "Incline Dumbbell Bench Press (DB)", "Dumbbell", "compound", "push", "chest", 0],
  ["flat-db-bench", "Flat Dumbbell Bench Press (DB)", "Dumbbell", "compound", "push", "chest", 0],
  ["decline-db-bench", "Decline Dumbbell Bench Press (DB)", "Dumbbell", "compound", "push", "chest", 0],
  ["db-shoulder-press", "Dumbbell Shoulder Press (DB)", "Dumbbell", "compound", "push", "deltoids", 0],
  ["arnold-press", "Arnold Dumbbell Press (DB)", "Dumbbell", "compound", "push", "deltoids", 0],
  ["db-lateral-raise", "Dumbbell Lateral Raise (DB)", "Dumbbell", "isolation", "isolation", "deltoids", 0],
  ["db-front-raise", "Dumbbell Front Raise (DB)", "Dumbbell", "isolation", "isolation", "deltoids", 0],
  ["db-rear-delt-fly", "Dumbbell Rear Delt Fly (DB)", "Dumbbell", "isolation", "isolation", "deltoids", 0],
  ["one-arm-db-row", "One-Arm Dumbbell Row (DB)", "Dumbbell", "compound", "pull", "lats", 1],
  ["db-row", "Dumbbell Bent-Over Row (DB)", "Dumbbell", "compound", "pull", "lats", 0],
  ["db-pullover", "Dumbbell Pullover (DB)", "Dumbbell", "compound", "pull", "lats", 0],
  ["db-rdl", "Dumbbell Romanian Deadlift (DB)", "Dumbbell", "compound", "hinge", "hamstrings", 0],
  ["goblet-squat", "Dumbbell Goblet Squat (DB)", "Dumbbell", "compound", "squat", "quadriceps", 0],
  ["db-walking-lunge", "Dumbbell Walking Lunge (DB)", "Dumbbell", "compound", "squat", "quadriceps", 1],
  ["db-split-squat", "Dumbbell Bulgarian Split Squat (DB)", "Dumbbell", "compound", "squat", "quadriceps", 1],
  ["db-step-up", "Dumbbell Step-Up (DB)", "Dumbbell", "compound", "squat", "quadriceps", 1],
  ["db-curl", "Dumbbell Curl (DB)", "Dumbbell", "isolation", "isolation", "biceps", 0],
  ["db-hammer-curl", "Dumbbell Hammer Curl (DB)", "Dumbbell", "isolation", "isolation", "biceps", 0],
  ["incline-db-curl", "Incline Dumbbell Curl (DB)", "Dumbbell", "isolation", "isolation", "biceps", 0],
  ["db-concentration-curl", "Dumbbell Concentration Curl (DB)", "Dumbbell", "isolation", "isolation", "biceps", 1],
  ["db-overhead-extension", "Dumbbell Overhead Triceps Extension (DB)", "Dumbbell", "isolation", "isolation", "triceps", 0],
  ["db-kickback", "Dumbbell Kickback (DB)", "Dumbbell", "isolation", "isolation", "triceps", 1],
  ["db-skull-crusher", "Dumbbell Skull Crusher (DB)", "Dumbbell", "isolation", "isolation", "triceps", 0],
  ["db-shrug", "Dumbbell Shrug (DB)", "Dumbbell", "isolation", "isolation", "trapezius", 0],
  ["db-calf-raise", "Dumbbell Calf Raise (DB)", "Dumbbell", "isolation", "isolation", "calves", 0],
  ["db-hip-thrust", "Dumbbell Hip Thrust (DB)", "Dumbbell", "compound", "hinge", "glutes", 0],
  ["db-fly", "Dumbbell Chest Fly (DB)", "Dumbbell", "isolation", "isolation", "chest", 0],
  ["incline-db-fly", "Incline Dumbbell Fly (DB)", "Dumbbell", "isolation", "isolation", "chest", 0],
  ["db-lateral-lunge", "Dumbbell Lateral Lunge (DB)", "Dumbbell", "compound", "squat", "quadriceps", 1],
  ["db-sumo-squat", "Dumbbell Sumo Squat (DB)", "Dumbbell", "compound", "squat", "glutes", 0],
  ["db-farmer-carry", "Dumbbell Farmer Carry (DB)", "Dumbbell", "compound", "carry", "forearms", 0],
  ["db-wrist-curl", "Dumbbell Wrist Curl (DB)", "Dumbbell", "isolation", "isolation", "forearms", 0],
  ["db-reverse-fly", "Dumbbell Reverse Fly (DB)", "Dumbbell", "isolation", "isolation", "deltoids", 0],
  ["db-z-press", "Dumbbell Z-Press (DB)", "Dumbbell", "compound", "push", "deltoids", 0],
  ["db-floor-press", "Dumbbell Floor Press (DB)", "Dumbbell", "compound", "push", "chest", 0],
  ["db-renegade-row", "Dumbbell Renegade Row (DB)", "Dumbbell", "compound", "pull", "lats", 0],
  ["db-stiff-leg", "Dumbbell Stiff-Leg Deadlift (DB)", "Dumbbell", "compound", "hinge", "hamstrings", 0],
  ["db-reverse-lunge", "Dumbbell Reverse Lunge (DB)", "Dumbbell", "compound", "squat", "quadriceps", 1],
  ["db-upright-row", "Dumbbell Upright Row (DB)", "Dumbbell", "compound", "pull", "trapezius", 0],
  ["db-snatch", "Single-Arm Dumbbell Snatch (DB)", "Dumbbell", "compound", "pull", "deltoids", 1],
  ["lat-pulldown", "Cable Lat Pulldown", "Cable", "compound", "pull", "lats", 0],
  ["seated-row", "Cable Seated Row", "Cable", "compound", "pull", "lats", 0],
  ["face-pull", "Cable Face Pull", "Cable", "compound", "pull", "deltoids", 0],
  ["straight-arm-pulldown", "Cable Straight-Arm Pulldown", "Cable", "isolation", "pull", "lats", 0],
  ["cable-chest-fly", "Cable Chest Fly", "Cable", "isolation", "isolation", "chest", 0],
  ["incline-cable-fly", "Incline Cable Fly", "Cable", "isolation", "isolation", "chest", 0],
  ["cable-crossover", "Cable Crossover", "Cable", "isolation", "isolation", "chest", 0],
  ["cable-low-fly", "Cable Low-to-High Fly", "Cable", "isolation", "isolation", "chest", 0],
  ["cable-lateral-raise", "Cable Lateral Raise", "Cable", "isolation", "isolation", "deltoids", 0],
  ["cable-front-raise", "Cable Front Raise", "Cable", "isolation", "isolation", "deltoids", 0],
  ["cable-rear-delt", "Cable Rear Delt Fly", "Cable", "isolation", "isolation", "deltoids", 0],
  ["cable-curl", "Cable Curl", "Cable", "isolation", "isolation", "biceps", 0],
  ["cable-hammer-curl", "Cable Hammer Curl", "Cable", "isolation", "isolation", "biceps", 0],
  ["cable-overhead-extension", "Cable Overhead Triceps Extension", "Cable", "isolation", "isolation", "triceps", 0],
  ["cable-pushdown", "Cable Triceps Pushdown", "Cable", "isolation", "isolation", "triceps", 0],
  ["cable-rope-pushdown", "Cable Rope Pushdown", "Cable", "isolation", "isolation", "triceps", 0],
  ["cable-kickback", "Cable Triceps Kickback", "Cable", "isolation", "isolation", "triceps", 1],
  ["cable-woodchop", "Cable Woodchop", "Cable", "compound", "core", "obliques", 1],
  ["pallof-press", "Cable Pallof Press", "Cable", "isolation", "core", "abs", 0],
  ["cable-crunch", "Cable Crunch", "Cable", "isolation", "core", "abs", 0],
  ["cable-pull-through", "Cable Pull-Through", "Cable", "compound", "hinge", "glutes", 0],
  ["cable-glute-kickback", "Cable Glute Kickback", "Cable", "isolation", "hinge", "glutes", 1],
  ["cable-upright-row", "Cable Upright Row", "Cable", "compound", "pull", "trapezius", 0],
  ["cable-shrug", "Cable Shrug", "Cable", "isolation", "isolation", "trapezius", 0],
  ["cable-reverse-curl", "Cable Reverse Curl", "Cable", "isolation", "isolation", "forearms", 0],
  ["cable-hip-abduction", "Cable Hip Abduction", "Cable", "isolation", "isolation", "glutes", 1],
  ["cable-hip-adduction", "Cable Hip Adduction", "Cable", "isolation", "isolation", "adductors", 1],
  ["cable-rdl", "Cable Romanian Deadlift", "Cable", "compound", "hinge", "hamstrings", 0],
  ["cable-overhead-press", "Cable Overhead Press", "Cable", "compound", "push", "deltoids", 0],
  ["cable-single-arm-row", "Cable Single-Arm Row", "Cable", "compound", "pull", "lats", 1],
  ["leg-press", "Machine Leg Press", "Machine", "compound", "squat", "quadriceps", 0],
  ["hack-squat", "Machine Hack Squat", "Machine", "compound", "squat", "quadriceps", 0],
  ["leg-extension", "Machine Leg Extension", "Machine", "isolation", "isolation", "quadriceps", 0],
  ["leg-curl", "Machine Leg Curl", "Machine", "isolation", "isolation", "hamstrings", 0],
  ["hip-abduction", "Machine Hip Abduction", "Machine", "isolation", "isolation", "glutes", 0],
  ["hip-adduction", "Machine Hip Adduction", "Machine", "isolation", "isolation", "adductors", 0],
  ["chest-press", "Machine Chest Press", "Machine", "compound", "push", "chest", 0],
  ["incline-chest-press", "Machine Incline Chest Press", "Machine", "compound", "push", "chest", 0],
  ["pec-deck", "Machine Pec Deck", "Machine", "isolation", "isolation", "chest", 0],
  ["machine-shoulder-press", "Machine Shoulder Press", "Machine", "compound", "push", "deltoids", 0],
  ["machine-lateral-raise", "Machine Lateral Raise", "Machine", "isolation", "isolation", "deltoids", 0],
  ["machine-lat-pulldown", "Machine Lat Pulldown", "Machine", "compound", "pull", "lats", 0],
  ["machine-seated-row", "Machine Seated Row", "Machine", "compound", "pull", "lats", 0],
  ["assisted-pull-up", "Machine Assisted Pull-Up", "Machine", "compound", "pull", "lats", 0],
  ["assisted-dip", "Machine Assisted Dip", "Machine", "compound", "push", "triceps", 0],
  ["machine-calf-raise", "Machine Calf Raise", "Machine", "isolation", "isolation", "calves", 0],
  ["back-extension", "Machine Back Extension", "Machine", "isolation", "hinge", "lower back", 0],
  ["machine-crunch", "Machine Ab Crunch", "Machine", "isolation", "core", "abs", 0],
  ["t-bar-row", "Machine T-Bar Row", "Machine", "compound", "pull", "lats", 0],
  ["smith-squat", "Smith Machine Squat", "Machine", "compound", "squat", "quadriceps", 0],
  ["smith-bench", "Smith Machine Bench Press", "Machine", "compound", "push", "chest", 0],
  ["smith-incline", "Smith Machine Incline Press", "Machine", "compound", "push", "chest", 0],
  ["preacher-curl", "Machine Preacher Curl", "Machine", "isolation", "isolation", "biceps", 0],
  ["machine-tricep-extension", "Machine Triceps Extension", "Machine", "isolation", "isolation", "triceps", 0],
  ["glute-drive", "Machine Glute Drive", "Machine", "compound", "hinge", "glutes", 0],
  ["push-up", "Push-Up", "Bodyweight", "compound", "push", "chest", 0],
  ["diamond-push-up", "Diamond Push-Up", "Bodyweight", "compound", "push", "triceps", 0],
  ["pike-push-up", "Pike Push-Up", "Bodyweight", "compound", "push", "deltoids", 0],
  ["dip", "Parallel Bar Dip", "Bodyweight", "compound", "push", "triceps", 0],
  ["pull-up", "Pull-Up", "Bodyweight", "compound", "pull", "lats", 0],
  ["chin-up", "Chin-Up", "Bodyweight", "compound", "pull", "biceps", 0],
  ["neutral-pull-up", "Neutral-Grip Pull-Up", "Bodyweight", "compound", "pull", "lats", 0],
  ["inverted-row", "Inverted Row", "Bodyweight", "compound", "pull", "lats", 0],
  ["bodyweight-squat", "Bodyweight Squat", "Bodyweight", "compound", "squat", "quadriceps", 0],
  ["jump-squat", "Jump Squat", "Bodyweight", "compound", "squat", "quadriceps", 0],
  ["walking-lunge", "Walking Lunge", "Bodyweight", "compound", "squat", "quadriceps", 1],
  ["reverse-lunge", "Reverse Lunge", "Bodyweight", "compound", "squat", "quadriceps", 1],
  ["bw-split-squat", "Bodyweight Bulgarian Split Squat", "Bodyweight", "compound", "squat", "quadriceps", 1],
  ["glute-bridge", "Glute Bridge", "Bodyweight", "compound", "hinge", "glutes", 0],
  ["bw-hip-thrust", "Bodyweight Hip Thrust", "Bodyweight", "compound", "hinge", "glutes", 0],
  ["plank", "Plank", "Bodyweight", "isolation", "core", "abs", 0],
  ["hanging-leg-raise", "Hanging Leg Raise", "Bodyweight", "isolation", "core", "abs", 0],
  ["crunch", "Crunch", "Bodyweight", "isolation", "core", "abs", 0],
  ["bicycle-crunch", "Bicycle Crunch", "Bodyweight", "isolation", "core", "obliques", 0],
  ["mountain-climber", "Mountain Climber", "Bodyweight", "compound", "core", "abs", 0],
  ["nordic-curl", "Nordic Hamstring Curl", "Bodyweight", "isolation", "hinge", "hamstrings", 0],
  ["bw-calf-raise", "Bodyweight Calf Raise", "Bodyweight", "isolation", "isolation", "calves", 0],
  ["handstand-push-up", "Handstand Push-Up", "Bodyweight", "compound", "push", "deltoids", 0],
  ["burpee", "Burpee", "Bodyweight", "compound", "squat", "quadriceps", 0],
  ["superman", "Superman Hold", "Bodyweight", "isolation", "hinge", "lower back", 0],
];

export function starterFoods(): MasterFoodRow[] {
  return FOODS.map((row) => {
    const [slug, name, unit, kcal, protein, carbs, fat, fiber, sugar, sodium] = row;
    const food: MasterFoodRow = {
      slug: `starter-${slug}`,
      name,
      brand: null,
      serving_size: 100,
      serving_unit: unit,
      calories_kcal: kcal,
      protein_g: protein,
      carbs_g: carbs,
      fat_g: fat,
      fiber_g: fiber,
      sugar_g: sugar,
      sodium_mg: sodium,
      barcode: null,
    };
    assertFood(food);
    return food;
  });
}

export function starterExercises(): MasterExerciseRow[] {
  return EXERCISES.map((row) => {
    const [slug, name, equipment, mechanic, pattern, muscle, unilateral] = row;
    const isolation = mechanic === "isolation";
    return {
      slug: `starter-${slug}`,
      name,
      aliases: name.includes("(DB)") ? ["db", name.replace(" (DB)", "")] : [],
      description: null,
      movement_pattern: pattern,
      mechanic,
      equipment,
      primary_muscles: [muscle],
      secondary_muscles: [],
      is_unilateral: unilateral === 1,
      default_rep_min: isolation ? 10 : 8,
      default_rep_max: isolation ? 15 : 12,
      instructions: null,
      gif_url: null,
    };
  });
}

export function partialNameMatch(name: string, query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = name.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

function assertFood(food: MasterFoodRow): void {
  if (food.serving_size !== 100) throw new Error(`${food.slug} must be per 100`);
  if (food.brand !== null || food.barcode !== null) throw new Error(`${food.slug} is a raw ingredient`);
  for (const value of [food.calories_kcal, food.protein_g, food.carbs_g, food.fat_g, food.fiber_g]) {
    if (value < 0) throw new Error(`${food.slug} has a negative macro`);
  }
  if ((food.sugar_g ?? 0) < 0 || (food.sodium_mg ?? 0) < 0) {
    throw new Error(`${food.slug} has a negative sugar or sodium`);
  }
  if (food.fiber_g > food.carbs_g + 0.05) throw new Error(`${food.slug} fiber exceeds carbohydrate`);
  if ((food.sugar_g ?? 0) > food.carbs_g + 0.05) throw new Error(`${food.slug} sugar exceeds carbohydrate`);
  if (food.calories_kcal > 902) throw new Error(`${food.slug} calories are out of range`);
}

function uniqueSlugs(rows: readonly { slug: string }[], label: string): void {
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.slug)) throw new Error(`Duplicate ${label} slug ${row.slug}`);
    seen.add(row.slug);
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const foods = starterFoods();
  const exercises = starterExercises();
  uniqueSlugs(foods, "food");
  uniqueSlugs(exercises, "exercise");
  if (foods.length !== 250) throw new Error(`Expected 250 foods, found ${foods.length}`);
  if (exercises.length !== 150) throw new Error(`Expected 150 exercises, found ${exercises.length}`);
  if (dryRun) {
    console.log(`starter catalog: ${foods.length} foods, ${exercises.length} exercises (dry run)`);
    return;
  }

  loadEnvFile(resolve(dirname(process.argv[1] ?? ""), ".env"));
  loadEnvFile(resolve(dirname(process.argv[1] ?? ""), "../../.env"));
  const supabase = createServiceClient();
  await upsertMasterRows(supabase, "master_foods", foods);
  await upsertMasterRows(supabase, "master_exercises", exercises);
  console.log(`starter catalog upserted: ${foods.length} foods, ${exercises.length} exercises`);
}

function createServiceClient() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Catalog writes use the service role because master tables are read-only for signed-in users.",
    );
  }
  if (serviceRoleKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is a publishable key. Use the service role key.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function loadEnvFile(path: string): void {
  if (!fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  await main();
}
