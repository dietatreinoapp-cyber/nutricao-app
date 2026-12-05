import { describe, expect, it } from "vitest";
import { groupClasses, orderByGroup } from "@/lib/food-groups";

describe("grupos de preparo", () => {
  it("mantém alimentos conectados juntos na posição do primeiro", () => {
    const items = [
      { id: "tapioca", position: 0, group_key: "g1" },
      { id: "cafe", position: 1, group_key: null },
      { id: "ovo", position: 2, group_key: "g1" },
    ];
    expect(orderByGroup(items).map((i) => i.id)).toEqual(["tapioca", "ovo", "cafe"]);
  });
  it("dá a mesma cor a todos os itens do grupo e cores diferentes a grupos diferentes", () => {
    const c = groupClasses([{ group_key: "a" }, { group_key: "b" }, { group_key: "a" }]);
    expect(c.size).toBe(2);
    expect(c.get("a")).not.toBe(c.get("b"));
  });
});
