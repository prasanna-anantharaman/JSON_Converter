import * as fs from "fs";
import * as path from "path";
import * as XLSX from "xlsx";

// Directories
const csvDir = path.join(__dirname, "excel_files");
const jsonDir = path.join(__dirname, "json_files");

// Ensure output directory exists
if (!fs.existsSync(jsonDir)) {
  fs.mkdirSync(jsonDir);
}

// Read all CSV files in the directory
const files = fs.readdirSync(csvDir).filter((file) => file.endsWith(".csv"));

files.forEach((file) => {
  const filePath = path.join(csvDir, file);
  // Read CSV as workbook
  const workbook = XLSX.readFile(filePath, { type: "file", raw: false });

  // Convert the first sheet to JSON
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json(sheet, { defval: null });

  // Write JSON to file
  const jsonFileName = path.basename(file, path.extname(file)) + ".json";
  const jsonFilePath = path.join(jsonDir, jsonFileName);
  fs.writeFileSync(jsonFilePath, JSON.stringify(json), "utf8");
  console.log(`Converted ${file} -> ${jsonFileName}`);
});
