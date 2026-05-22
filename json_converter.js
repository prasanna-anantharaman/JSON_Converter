"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
var fs = require("fs");
var path = require("path");
var XLSX = require("xlsx");
// Directories
var csvDir = path.join(__dirname, "excel_files");
var jsonDir = path.join(__dirname, "json_files");
// Ensure output directory exists
if (!fs.existsSync(jsonDir)) {
  fs.mkdirSync(jsonDir);
}
// Read all CSV files in the directory
var files = fs.readdirSync(csvDir).filter(function (file) {
  return file.endsWith(".xlsx");
});
files.forEach(function (file) {
  var filePath = path.join(csvDir, file);
  // Read CSV as workbook
  var workbook = XLSX.readFile(filePath, { type: "file", raw: false });
  // Convert the first sheet to JSON
  var sheetName = workbook.SheetNames[0];
  var sheet = workbook.Sheets[sheetName];
  var json = XLSX.utils.sheet_to_json(sheet, { defval: null });
  // Write JSON to file
  var jsonFileName = path.basename(file, path.extname(file)) + ".json";
  var jsonFilePath = path.join(jsonDir, jsonFileName);
  fs.writeFileSync(jsonFilePath, JSON.stringify(json, null, 2), "utf8");
  console.log("Converted ".concat(file, " -> ").concat(jsonFileName));
});
