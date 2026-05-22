const fs = require("fs");
const path = require("path");

// Read and parse CSV file
function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  const headers = lines[0].split(",").map((h) => h.trim());

  const data = lines.slice(1).map((line) => {
    const values = line.split(",").map((v) => v.trim());
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = values[index];
    });
    return obj;
  });

  return data;
}

// Filter for DISK_MLC and Random Access
function filterDiskMLC(data) {
  return data.filter(
    (row) => row.DiskType === "DISK_MLC" && row.Access === "Random"
  );
}

// Get unique combinations of readpercent and blocksize
function getUniqueCombinations(filteredData) {
  const combinations = new Set();
  const uniqueReadPercent = new Set();
  const uniqueBlockSize = new Set();

  filteredData.forEach((row) => {
    const combo = `${row.readpercent}|${row.blocksize}`;
    combinations.add(combo);
    uniqueReadPercent.add(row.readpercent);
    uniqueBlockSize.add(row.blocksize);
  });

  // Convert back to array of objects
  const uniqueCombos = Array.from(combinations).map((combo) => {
    const [readpercent, blocksize] = combo.split("|");
    return { readpercent, blocksize };
  });

  return {
    combinations: uniqueCombos,
    uniqueReadPercent: Array.from(uniqueReadPercent).sort(
      (a, b) => Number(a) - Number(b)
    ),
    uniqueBlockSize: Array.from(uniqueBlockSize).sort(
      (a, b) => Number(a) - Number(b)
    ),
  };
}

// Main execution
const csvFilePath = path.join(__dirname, "your_file.csv");

try {
  const data = parseCSV(csvFilePath);
  console.log(`Total rows: ${data.length}`);

  const filtered = filterDiskMLC(data);
  console.log(`Filtered rows (DISK_MLC + Random): ${filtered.length}`);

  const result = getUniqueCombinations(filtered);

  console.log("\nUnique readpercent and blocksize combinations:");
  console.table(result.combinations);

  console.log("\nUnique readpercent values:", result.uniqueReadPercent);
  console.log("Unique blocksize values:", result.uniqueBlockSize);
  console.log(`\nTotal unique combinations: ${result.combinations.length}`);
} catch (error) {
  console.error("Error:", error.message);
}
