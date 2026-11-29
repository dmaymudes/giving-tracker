// Public identifiers only. Access to the data is controlled by the Google Sheet's sharing settings.
window.GT_CONFIG = {
  clientId: "71665477426-o3n6fp09gpljcr4rlm6h2u6c7k2q8prt.apps.googleusercontent.com",
  spreadsheetId: "1gwF3v2gAHAYq07E3d5hEgnz4DN_Uz7jsFHoE-TMrNH0",
  // Per-file access: the page can only open the one sheet the user grants through Google's picker.
  scope: "https://www.googleapis.com/auth/drive.file",
  apiKey: "AIzaSyDrqG9PQA3A5CQqa_3YcgQaPafLNhiovOI", // browser key, restricted to this site's address
  appId: "71665477426", // Google Cloud project number (the prefix of the client ID)
  // How each vehicle can pay. A vehicle with one method gets it filled in automatically; vehicles not listed offer every method.
  methods: {
    "Foundation": ["Check", "eCheck", "Card"],
    "DAF": ["Online grant"],
    "Fidelity": ["Online grant"],
    "Cape Cod Foundation": ["Online grant"]
  },
  // Vehicles a gift can be moved between on the Execute screen at payment time
  switchable: ["Foundation", "DAF"],
  // Extra methods offered only when recording a payment already made (for overhead such as the IRS)
  paymentExtras: { "Foundation": ["EFTPS", "Other"] },
  tiers: [20000, 15000, 10000, 7500, 5000, 2500, 1000, 0]
};
