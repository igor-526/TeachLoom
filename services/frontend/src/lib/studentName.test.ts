import { describe, expect, it } from "vitest";
import { formatStudentName } from "./studentName";

function person(lastName: string, firstName: string, middleName = "") {
  return { last_name: lastName, first_name: firstName, middle_name: middleName };
}

describe("formatStudentName", () => {
  it("сокращает отчество до инициала", () => {
    expect(formatStudentName(person("Иванов", "Иван", "Петрович"))).toBe("Иванов Иван П.");
    expect(formatStudentName(person("Петров", "Пётр"))).toBe("Петров Пётр");
    expect(formatStudentName(person("Сидоров", "Сидор", "  "))).toBe("Сидоров Сидор");
  });

  it("без фамилии начинается с имени", () => {
    expect(formatStudentName(person("", "Мария", "Ивановна"))).toBe("Мария И.");
    expect(formatStudentName(person("", "Мария"))).toBe("Мария");
  });

  it("обрезает пробелы по краям частей", () => {
    expect(formatStudentName(person("  Иванов ", " Иван ", " Петрович"))).toBe(
      "Иванов Иван П.",
    );
  });
});
