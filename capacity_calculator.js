const XLSX = require("xlsx");
const fs = require("fs");

const capacityDrives = [
  { type: "readcache", capacities: [960, 1920, 3840] },
  { type: "performance", capacities: [960, 1920, 3840, 7680, 15360, 30720] },
  { type: "standard", capacities: [600, 1200, 1800, 2400] },
  {
    type: "archive",
    capacities: [
      6000, 8000, 10000, 12000, 14000, 16000, 18000, 20000, 22000, 24000,
    ],
  },
];

const allCapacities = capacityDrives.flatMap((d) => d.capacities);

const MSA_drivesPerDG = Array.from({ length: 117 }, (_, i) => i + 12); // 12 to 128
const MSA_diskGroups = Array.from({ length: 4 }, (_, i) => i + 1); // 0 to 4
const Raid5_drivesPerDG = Array.from({ length: 16 }, (_, i) => i + 3); // 3 to 18
const Raid6_drivesPerDG = Array.from({ length: 16 }, (_, i) => i + 4); // 4 to 18
const Raid10_drivePerDG = [2];
const Non_MSA_diskGroups = Array.from({ length: 16 }, (_, i) => i + 1); // 1 to 16
const raid10_subgroups = [0, 2, 3, 4, 5, 6, 7, 8];
const ReadCache_drivesPerDG = [1, 2];

const stripWidth = 10;
const parity = 2;
const DiskgroupoverheadGiB = 16;
const Drivebackoff = 0.1;
const Driveblocksize = 512;
const RAIDoverheadGiB = 1;
const spare = 2;

const calculateRealDriveCapacity = (DRIVE_IN_GB) => {
  const LBAs = 97696368 + 1953504 * (DRIVE_IN_GB - 50);
  const RealcapacityGB = (LBAs * Driveblocksize) / 1000 / 1000 / 1000;
  const UseablecapacityGiB =
    (RealcapacityGB * (1 - Drivebackoff / 100) * 1000 * 1000 * 1000) /
    1024 /
    1024 /
    1024;
  const RAIDOverCapacityGiB = UseablecapacityGiB - RAIDoverheadGiB;
  return RAIDOverCapacityGiB;
};

const excelDir = "./Excel_files";
if (!fs.existsSync(excelDir)) {
  fs.mkdirSync(excelDir);
}

// RAID configurations
const raidConfigs = [
  {
    name: "MSA_dp+",
    drivesPerDG: MSA_drivesPerDG,
    diskGroups: MSA_diskGroups,
    extraLoop: null,
    calculation: ({ drivePerDG, diskGroup, realDriveCapacity }) => {
      if (diskGroup === 0) return null;

      const totalDrives = drivePerDG * diskGroup;
      if (totalDrives > 240) return null;

      // Dynamic spare calculation: 2 base spares + 1 for every 24 drives above 24
      const dynamicSpare = 2 + Math.ceil(Math.max(0, totalDrives - 24) / 24);
      if (dynamicSpare >= drivePerDG) return null;

      const intSize = parseInt(realDriveCapacity.toString());
      const useddrivezones = intSize * (drivePerDG - dynamicSpare);
      const sparesdrivezones = intSize * dynamicSpare;
      const excesszones = useddrivezones % 10;
      const usabledrivezones = useddrivezones - excesszones;
      const basicCapacity =
        (usabledrivezones * (stripWidth - parity)) / stripWidth;
      const usableCapacity = (basicCapacity - DiskgroupoverheadGiB) * diskGroup;
      const spareCapacity = sparesdrivezones + excesszones;

      return {
        spares: dynamicSpare,
        usableCapacity: usableCapacity > 0 ? usableCapacity : 0,
        spareCapacity,
        totalDrives,
      };
    },
  },
  {
    name: "Raid_6",
    drivesPerDG: Raid6_drivesPerDG,
    diskGroups: Non_MSA_diskGroups,
    extraLoop: null,
    calculation: ({ drivePerDG, diskGroup, realDriveCapacity }) => {
      if (diskGroup === 0) return null;
      const usableCapacity =
        (realDriveCapacity * Math.max(1, drivePerDG - 2) -
          DiskgroupoverheadGiB) *
        diskGroup;
      const totalDrives = drivePerDG * diskGroup;
      if (totalDrives > 240) return null;
      return {
        usableCapacity: usableCapacity > 0 ? usableCapacity : 0,
        totalDrives,
      };
    },
  },
  {
    name: "Read_Cache",
    drivesPerDG: [1, 2], // Max drive count is 2
    diskGroups: [1], // Max disk group is 1
    extraLoop: null,
    calculation: ({ drivePerDG, diskGroup, realDriveCapacity }) => {
      if (diskGroup === 0) return null;
      const totalDrives = drivePerDG * diskGroup;
      if (totalDrives > 2) return null;
      const usableCapacity =
        (realDriveCapacity * drivePerDG - DiskgroupoverheadGiB) * diskGroup;
      if (usableCapacity > 3.8 * 1024) return null; // Max capacity 3.8 TiB
      return {
        spares: 0, // Spares always 0
        usableCapacity: usableCapacity > 0 ? usableCapacity : 0,
        totalDrives,
      };
    },
  },
  {
    name: "Raid_5",
    drivesPerDG: Raid5_drivesPerDG,
    diskGroups: Non_MSA_diskGroups,
    extraLoop: null,
    calculation: ({ drivePerDG, diskGroup, realDriveCapacity }) => {
      if (diskGroup === 0) return null;
      const usableCapacity =
        (realDriveCapacity * Math.max(1, drivePerDG - 1) -
          DiskgroupoverheadGiB) *
        diskGroup;
      const totalDrives = drivePerDG * diskGroup;
      if (totalDrives > 240) return null;
      return {
        usableCapacity: usableCapacity > 0 ? usableCapacity : 0,
        totalDrives,
      };
    },
  },
  {
    name: "Raid_10",
    drivesPerDG: Raid10_drivePerDG,
    diskGroups: Non_MSA_diskGroups,
    extraLoop: raid10_subgroups,
    calculation: ({ drivePerDG, diskGroup, realDriveCapacity, subgroup }) => {
      if (diskGroup === 0) return null;
      const usableCapacity =
        (realDriveCapacity * (subgroup === 0 ? 1 : subgroup) -
          DiskgroupoverheadGiB) *
        diskGroup;
      const totalDrives =
        drivePerDG * (subgroup === 0 ? 1 : subgroup) * diskGroup;
      if (totalDrives > 240) return null;
      return {
        raid10_subgroup: subgroup,
        usableCapacity: usableCapacity > 0 ? usableCapacity : 0,
        totalDrives,
      };
    },
  },
];

// Main dynamic loop
for (const raid of raidConfigs) {
  const results = [];
  console.log(`\nStarting combination generation for ${raid.name}...`);
  let capacitiesToUse = allCapacities;
  if (raid.name === "Read_Cache") {
    capacitiesToUse = capacityDrives.find(
      (d) => d.type === "readcache"
    ).capacities; // Only readcache drives
  }
  for (const [capIdx, capacity] of capacitiesToUse.entries()) {
    const realDriveCapacity = calculateRealDriveCapacity(capacity);
    for (const drivePerDG of raid.drivesPerDG) {
      for (const diskGroup of raid.diskGroups) {
        if (raid.extraLoop) {
          for (const subgroup of raid.extraLoop) {
            const calcResult = raid.calculation({
              drivePerDG,
              diskGroup,
              realDriveCapacity,
              subgroup,
            });
            if (!calcResult) continue;
            results.push({
              raidType: raid.name,
              driveCapacityGB: capacity,
              realDriveCapacity,
              drivesPerDG: drivePerDG,
              diskGroups: diskGroup,
              ...calcResult,
            });
          }
        } else {
          const calcResult = raid.calculation({
            drivePerDG,
            diskGroup,
            realDriveCapacity,
          });
          if (!calcResult) continue;
          results.push({
            raidType: raid.name,
            driveCapacityGB: capacity,
            realDriveCapacity,
            drivesPerDG: drivePerDG,
            diskGroups: diskGroup,
            ...calcResult,
          });
        }
        if (results.length % 100000 === 0 && results.length > 0) {
          console.log(
            `[${raid.name}] Generated ${results.length} records so far...`
          );
        }
      }
    }
  }
  // Export to Excel
  const worksheet = XLSX.utils.json_to_sheet(results);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    `${raid.name}_Combinations`
  );
  XLSX.writeFile(workbook, `${excelDir}/${raid.name}_combinations.xlsx`);
  console.log(`[${raid.name}] Done! Total results: ${results.length}`);
}
