import { describe, expect, it } from "vitest";
import { fileKind } from "@/server/builder/file-type";
import { zipOf } from "./zip";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const docx = zipOf(["[Content_Types].xml", "word/document.xml"]);

describe("fileKind", () => {
  it.each([
    ["notes.pdf", Buffer.from("%PDF-1.7\n...")],
    ["NOTES.PDF", Buffer.from("%PDF-1.7\n...")],
    ["pic.png", PNG],
    ["a.docx", docx],
    ["a.xlsx", zipOf(["[Content_Types].xml", "xl/workbook.xml"])],
    ["a.pptx", zipOf(["[Content_Types].xml", "ppt/presentation.xml"])],
    ["any.zip", zipOf(["readme.txt"])],
    ["list.csv", Buffer.from("নাম,দাম\nক,১০\n")],
    ["note.txt", Buffer.from("হ্যালো\r\n")],
  ])("accepts %s", (name, bytes) => {
    expect(fileKind(name, bytes)).toBe(name.split(".").pop()!.toLowerCase());
  });

  it.each([
    ["a program called pdf", "a.pdf", Buffer.from("MZ\x90\x00")],
    ["a web page called pdf", "a.pdf", Buffer.from("<html><script>1</script>")],
    ["a picture with another picture's name", "a.jpg", PNG],
    ["a spreadsheet called docx", "a.docx", zipOf(["[Content_Types].xml", "xl/workbook.xml"])],
    ["a plain zip called docx", "a.docx", zipOf(["readme.txt"])],
    ["an Office file with macros", "a.docx", zipOf(["[Content_Types].xml", "word/document.xml", "word/vbaProject.bin"])],
    ["binary called txt", "a.txt", Buffer.from([0, 1, 2, 3])],
    ["text that is not UTF-8", "a.csv", Buffer.from([0xff, 0xfe, 0x41])],
    ["a cut-off zip", "a.zip", docx.subarray(0, 40)],
    ["a type that is not allowed", "a.html", Buffer.from("<p>")],
    ["a program", "a.exe", Buffer.from("MZ")],
    ["no extension", "README", Buffer.from("text")],
    ["an inherited property name", "a.constructor", Buffer.from("text")],
    ["an empty file", "a.txt", Buffer.alloc(0)],
  ])("refuses %s", (_what, name, bytes) => {
    expect(fileKind(name, bytes)).toBeNull();
  });
});
