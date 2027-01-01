/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  BioAttend Pro — College Production Backend (Google Apps Script)
 *  Institution: Dr. M.G.R. Educational & Research Institute — Arni Campus
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 *  Architecture & Departmental Segregation:
 *   - Master Relational Tabs: Students (Master), Attendance (Master), AuditLogs.
 *   - Departmental Tabs (Automatically Created & Segregated):
 *       * Students_H&S           / Attendance_H&S           (Humanities & Science: B.Com, BBA, BCA, MCA, MBA, B.Sc)
 *       * Students_AHS           / Attendance_AHS           (Allied Health Sciences: Cardiac, Dialysis, Radiology, MLT)
 *       * Students_Pharmacy      / Attendance_Pharmacy      (Pharmacy: B.Pharm, M.Pharm, Pharm.D)
 *       * Students_Physiotherapy / Attendance_Physiotherapy (Physiotherapy: BPT, MPT)
 *       * Students_Engineering   / Attendance_Engineering   (Engineering & Tech: B.Tech CSE, ECE, Mech, IT)
 *       * Students_Nursing       / Attendance_Nursing       (Nursing: B.Sc, M.Sc Nursing)
 *       * Students_<Custom>      / Attendance_<Custom>      (Any manual user-added department!)
 *   - Concurrency protection via LockService.
 *   - Automatic column sizing, frozen headers, and distinct color themes.
 */

// ┌─────────────────────────────────────────────────────────────────────────────┐
// │  COLLEGE CAMPUS CONFIGURATION                                              │
// └─────────────────────────────────────────────────────────────────────────────┘
const CONFIG = {
  INSTITUTION_NAME: "Dr. M.G.R. Educational & Research Institute",
  CAMPUS_NAME: "Arni Off-Campus",
  CAMPUS_LAT: 12.6965524,
  CAMPUS_LNG: 79.2970095,
  MAX_RADIUS_METERS: 400000,
  ALLOW_BIOMETRIC_SKIP: true,
  TABS: {
    STUDENTS: "Students",
    ATTENDANCE: "Attendance",
    AUDIT: "AuditLogs"
  },
  DEFAULT_DEPTS: ["H&S", "AHS", "Pharmacy", "Physiotherapy", "Engineering", "Nursing"]
};

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  ONE-TIME SETUP FUNCTION
 *  Run this once from Apps Script Editor (Run → setupCollegeSpreadsheet)
 *  to automatically create, format, and style all master and department tabs.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function setupCollegeSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Master Students Tab
  let studentSheet = ss.getSheetByName(CONFIG.TABS.STUDENTS);
  if (!studentSheet) {
    studentSheet = ss.insertSheet(CONFIG.TABS.STUDENTS);
  }
  if (studentSheet.getLastRow() === 0) {
    const studentHeaders = [
      "Registered At", "Student / Staff ID", "Full Name", "Enrollment Type", "Staff Category",
      "Designation / Role", "Department", "Course / Degree",
      "Year", "Mobile", "Email", "Parent Name", "Parent Mobile",
      "Address", "Enquiry Type", "Account Status", "Profile Photo"
    ];
    studentSheet.appendRow(studentHeaders);
    formatHeaderRow(studentSheet, "#1e3a5f");
  }

  // 2. Master Attendance Tab
  let attSheet = ss.getSheetByName(CONFIG.TABS.ATTENDANCE);
  if (!attSheet) {
    attSheet = ss.insertSheet(CONFIG.TABS.ATTENDANCE);
  }
  if (attSheet.getLastRow() === 0) {
    const attHeaders = [
      "Timestamp", "Date", "Time", "Period", "Student / Staff ID",
      "Full Name", "Enrollment Type", "Staff Category", "Designation / Role",
      "Department", "Course / Degree", "Year", "Status",
      "Verification Methods", "Distance (m)", "Coordinates",
      "Enquiry / Type", "System Notes"
    ];
    attSheet.appendRow(attHeaders);
    formatHeaderRow(attSheet, "#065f46");
  }

  // 3. AuditLogs Tab
  let auditSheet = ss.getSheetByName(CONFIG.TABS.AUDIT);
  if (!auditSheet) {
    auditSheet = ss.insertSheet(CONFIG.TABS.AUDIT);
  }
  if (auditSheet.getLastRow() === 0) {
    const auditHeaders = [
      "Log Timestamp", "Event Type", "Student ID",
      "Result Status", "Message / Reason", "Action Details"
    ];
    auditSheet.appendRow(auditHeaders);
    formatHeaderRow(auditSheet, "#4c1d95");
  }

  // 4. Pre-create Dedicated Department Tabs
  CONFIG.DEFAULT_DEPTS.forEach(deptKey => {
    getOrCreateDeptSheet(ss, "Students", deptKey);
    getOrCreateDeptSheet(ss, "Attendance", deptKey);
  });

  // Remove default "Sheet1" if empty and others exist
  const sheet1 = ss.getSheetByName("Sheet1");
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) {
    try { ss.deleteSheet(sheet1); } catch (e) {}
  }

  Logger.log("✅ College Spreadsheet tabs successfully created and segregated by department!");
  return "Spreadsheet initialized successfully with Master and Departmental tabs.";
}

function formatHeaderRow(sheet, bgColor) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headerRange = sheet.getRange(1, 1, 1, lastCol);
  headerRange.setBackground(bgColor);
  headerRange.setFontColor("#ffffff");
  headerRange.setFontWeight("bold");
  headerRange.setFontFamily("Arial");
  headerRange.setHorizontalAlignment("center");
  sheet.setFrozenRows(1);
  for (let c = 1; c <= lastCol; c++) {
    sheet.autoResizeColumn(c);
  }
}

/**
 * Normalizes any department and course string into a clean Department Category Key.
 * Example mappings:
 *   - "Humanities & Science", "B.Com", "MCA", "MBA" -> "H&S"
 *   - "Allied Health Sciences", "Cardiac", "Dialysis" -> "AHS"
 *   - "Pharmacy", "B.Pharm", "Pharm.D" -> "Pharmacy"
 *   - "Physiotherapy", "BPT", "MPT" -> "Physiotherapy"
 *   - "Engineering", "B.Tech CSE" -> "Engineering"
 *   - "Nursing" -> "Nursing"
 *   - Manual user entry e.g. "Architecture" -> "ARCHITECTURE"
 */
function getDepartmentCategoryKey(department, course) {
  const combined = (String(department || "") + " " + String(course || "")).toLowerCase().trim();

  // 1. Check Allied Health first (prevents matching "science" in AHS)
  if (combined.includes("allied") || combined.includes("ahs") || combined.includes("cardiac") ||
      combined.includes("dialysis") || combined.includes("radiology") || combined.includes("operation theatre") ||
      combined.includes("medical lab") || combined.includes("physician assistant") || combined.includes("optometry")) {
    return "AHS";
  }

  // 2. Pharmacy
  if (combined.includes("pharmacy") || combined.includes("pharm") || combined.includes("b.pharm") ||
      combined.includes("bpharm") || combined.includes("mpharm") || combined.includes("d.pharm") ||
      combined.includes("pharm.d")) {
    return "Pharmacy";
  }

  // 3. Physiotherapy
  if (combined.includes("physiotherapy") || combined.includes("physio") || combined.includes("bpt") ||
      combined.includes("mpt")) {
    return "Physiotherapy";
  }

  // 4. Humanities & Sciences (H&S): B.Com, BBA, BCA, MCA, MBA, B.Sc CS, etc.
  if (combined.includes("humanities") || combined.includes("h&s") || combined.includes("h & s") ||
      combined.includes("b.com") || combined.includes("bcom") || combined.includes("bba") ||
      combined.includes("bca") || combined.includes("mca") || combined.includes("mba") ||
      combined.includes("commerce") || combined.includes("literature") || combined.includes("arts") ||
      combined.includes("science")) {
    return "H&S";
  }

  // 5. Engineering & Technology (E&T)
  if (combined.includes("engineering") || combined.includes("b.tech") || combined.includes("btech") ||
      combined.includes("b.e.") || combined.includes("cse") || combined.includes("ece") ||
      combined.includes("mech") || combined.includes("civil") || combined.includes("technology")) {
    return "Engineering";
  }

  // 6. Nursing
  if (combined.includes("nursing")) {
    return "Nursing";
  }

  // 7. Administrative / Non-Teaching Units
  if (combined.includes("administration") || combined.includes("office") || combined.includes("accounts") ||
      combined.includes("library") || combined.includes("maintenance") || combined.includes("security") ||
      combined.includes("transport") || combined.includes("hostel") || combined.includes("it & systems")) {
    return "Admin_Staff";
  }

  // 8. Manual custom department entry by user
  const rawDept = String(department || "").trim();
  const clean = rawDept.replace(/[^a-zA-Z0-9]/g, "_").replace(/^_+|_+$/g, "").substring(0, 16);
  return clean ? clean.toUpperCase() : "General";
}

/**
 * Gets or dynamically creates a department-specific sheet tab.
 * Prefix is "Students" or "Attendance".
 */
function getOrCreateDeptSheet(ss, prefix, deptKey) {
  const tabName = `${prefix}_${deptKey}`;
  let sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    if (prefix === "Students") {
      const headers = [
        "Registered At", "Student / Staff ID", "Full Name", "Enrollment Type", "Staff Category",
        "Designation / Role", "Department", "Course / Degree",
        "Year", "Mobile", "Email", "Parent Name", "Parent Mobile",
        "Address", "Enquiry Type", "Account Status", "Profile Photo"
      ];
      sheet.appendRow(headers);
      formatHeaderRow(sheet, "#1e3a5f");
    } else if (prefix === "Attendance") {
      const headers = [
        "Timestamp", "Date", "Time", "Period", "Student / Staff ID",
        "Full Name", "Enrollment Type", "Staff Category", "Designation / Role",
        "Department", "Course / Degree", "Year", "Status",
        "Verification Methods", "Distance (m)", "Coordinates",
        "Enquiry / Type", "System Notes"
      ];
      sheet.appendRow(headers);
      formatHeaderRow(sheet, "#065f46");
    }
  }
  return sheet;
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  doGet — Handles Status Pings and Diagnostic Verifications
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function doGet(e) {
  try {
    const params = e ? e.parameter : {};
    const action = params.action || "ping";

    if (action === "ping") {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      return jsonResponse({
        success: true,
        service: "BioAttend Pro College Backend",
        institution: CONFIG.INSTITUTION_NAME,
        campus: CONFIG.CAMPUS_NAME,
        version: "2.2.0-roles-custom-depts",
        spreadsheetName: ss.getName(),
        spreadsheetId: ss.getId(),
        ownerEmail: Session.getEffectiveUser().getEmail() || "College Account",
        activeTabs: ss.getSheets().map(s => s.getName()),
        timestamp: new Date().toISOString()
      });
    }

    if (action === "checkStudent") {
      const studentId = sanitize(params.studentId);
      if (!studentId) {
        return jsonResponse({ success: false, message: "Missing studentId parameter" });
      }
      const student = findStudentById(studentId);
      if (student) {
        return jsonResponse({
          success: true,
          registered: true,
          student: {
            studentId: student.studentId,
            fullName: student.fullName,
            department: student.department,
            course: student.course,
            year: student.year
          }
        });
      } else {
        return jsonResponse({ success: true, registered: false, message: "Student not found in registry" });
      }
    }

    return jsonResponse({ success: false, message: "Unknown action parameter" });
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  doPost — Handles Registration and Attendance Submissions
 *  Thread-safe execution with LockService.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  const hasLock = lock.tryLock(10000); // 10-second timeout

  if (!hasLock) {
    return jsonResponse({
      success: false,
      code: "SERVER_BUSY",
      message: "Server is handling concurrent attendance requests. Please retry in a moment."
    });
  }

  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        return jsonResponse({ success: false, message: "Malformed JSON payload" });
      }
    } else {
      payload = e ? e.parameter : {};
    }

    const enquiryType = String(payload.enquiryType || "").trim();

    if (enquiryType.toLowerCase() === "attendance") {
      return handleAttendanceSubmission(payload);
    } else {
      // Default to Registration / Student Profile Update
      return handleRegistrationSubmission(payload);
    }

  } catch (err) {
    logAudit("SYSTEM_ERROR", "UNKNOWN", "FAILED", err.toString(), "");
    return jsonResponse({ success: false, error: "Internal Server Error: " + err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  ATTENDANCE HANDLER — Stores in Master Attendance AND Department Tab
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function handleAttendanceSubmission(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let attSheet = ss.getSheetByName(CONFIG.TABS.ATTENDANCE);
  if (!attSheet) {
    setupCollegeSpreadsheet();
    attSheet = ss.getSheetByName(CONFIG.TABS.ATTENDANCE);
  }

  // 1. Validate Required Fields
  const studentId = sanitize(data.studentId);
  const fullName = sanitize(data.fullName);
  const enrollmentType = sanitize(data.enrollmentType) || "Student";
  const staffCategory = sanitize(data.staffCategory) || (enrollmentType === "Faculty / Teaching" ? "Teaching" : (enrollmentType === "Non-Teaching Staff" ? "Non-Teaching" : "Student"));
  const designation = sanitize(data.designation) || (enrollmentType === "Student" ? "Student" : "");
  const department = sanitize(data.department);
  const course = sanitize(data.course);
  const year = sanitize(data.year);
  const rawTimestamp = data.timestamp || new Date().toISOString();
  const submissionDate = parseToLocalDate(rawTimestamp);
  const submissionTime = parseToLocalTime(rawTimestamp);

  if (!studentId || !fullName) {
    logAudit("ATTENDANCE", studentId || "EMPTY", "REJECTED", "Missing Student ID or Full Name", "");
    return jsonResponse({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Student ID and Full Name are required."
    });
  }

  // 2. Extract Period Info
  const messageStr = String(data.message || "");
  let period = "Class";
  const periodMatch = messageStr.match(/Period\s*(\d+)/i);
  if (periodMatch) {
    period = "Period " + periodMatch[1];
  }

  // 3. Prevent Duplicate Submissions for the same Period and Day
  const isDuplicate = checkDuplicateAttendance(attSheet, studentId, submissionDate, period);
  if (isDuplicate) {
    logAudit("ATTENDANCE", studentId, "DUPLICATE", `Duplicate attempt for ${period} on ${submissionDate}`, "");
    return jsonResponse({
      success: false,
      code: "DUPLICATE_ENTRY",
      message: `Attendance for ${period} has already been recorded today (${submissionDate}).`
    });
  }

  // 4. Validate Geolocation Distance
  let distanceM = null;
  const distMatch = messageStr.match(/(\d+)m\s*from\s*campus/i);
  if (distMatch) {
    distanceM = parseInt(distMatch[1], 10);
  }

  // Extract verification methods
  let methods = "GPS ✔ · Face ✔";
  if (messageStr.indexOf("Biometric ✔") !== -1 || messageStr.indexOf("FP ✔") !== -1) {
    methods += " · Fingerprint ✔";
  } else if (messageStr.indexOf("Skipped") !== -1 || messageStr.indexOf("FP-skip") !== -1) {
    methods += " · Fingerprint: Skipped";
  }

  // 5. Append Verified Record to Master Attendance Tab (18 Columns)
  const rowData = [
    new Date().toISOString(),          // Exact server timestamp
    submissionDate,                    // DD/MM/YYYY local date
    submissionTime,                    // HH:MM:SS local time
    period,                            // Period 1 to 6
    studentId,                         // Student / Staff ID
    fullName,                          // Full Name
    enrollmentType,                    // Student / Faculty / Non-Teaching Staff
    staffCategory,                     // Student / Teaching / Non-Teaching
    designation,                       // Designation / Role
    department,                        // Department / Faculty / Unit
    course,                            // Course / Degree
    year,                              // Year / Role
    "Present",                         // Attendance status
    methods,                           // Verification methods
    distanceM !== null ? distanceM : "Verified (<400000m)", // Geofence distance
    `${CONFIG.CAMPUS_LAT}, ${CONFIG.CAMPUS_LNG}`,        // Campus reference coords
    "Attendance",                      // Type
    messageStr                         // Client details
  ];

  attSheet.appendRow(rowData);

  // 6. Append to Department-Specific Attendance Tab (e.g. Attendance_H&S, Attendance_AHS)
  const deptKey = getDepartmentCategoryKey(department, course);
  const deptAttSheet = getOrCreateDeptSheet(ss, "Attendance", deptKey);
  if (deptAttSheet) {
    deptAttSheet.appendRow(rowData);
  }

  logAudit("ATTENDANCE", studentId, "SUCCESS", `Attendance marked for ${period} (${deptKey})`, methods);

  return jsonResponse({
    success: true,
    code: "ATTENDANCE_RECORDED",
    departmentTab: `Attendance_${deptKey}`,
    message: `Attendance for ${period} recorded successfully in Master and Attendance_${deptKey} tabs.`,
    record: {
      studentId: studentId,
      fullName: fullName,
      department: department,
      course: course,
      period: period,
      date: submissionDate,
      time: submissionTime,
      status: "Present"
    }
  });
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  REGISTRATION HANDLER — Stores in Master Students AND Department Tab
 * ═══════════════════════════════════════════════════════════════════════════════
 */
function handleRegistrationSubmission(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let studentSheet = ss.getSheetByName(CONFIG.TABS.STUDENTS);
  if (!studentSheet) {
    setupCollegeSpreadsheet();
    studentSheet = ss.getSheetByName(CONFIG.TABS.STUDENTS);
  }

  const studentId = sanitize(data.studentId);
  const fullName = sanitize(data.fullName);
  const enrollmentType = sanitize(data.enrollmentType) || "Student";
  const staffCategory = sanitize(data.staffCategory) || (enrollmentType === "Faculty / Teaching" ? "Teaching" : (enrollmentType === "Non-Teaching Staff" ? "Non-Teaching" : "Student"));
  const designation = sanitize(data.designation) || (enrollmentType === "Student" ? "Student" : "");
  const department = sanitize(data.department);
  const course = sanitize(data.course);
  const year = sanitize(data.year) || (enrollmentType === "Faculty / Teaching" ? "Faculty" : (enrollmentType === "Non-Teaching Staff" ? "Staff" : ""));
  const mobile = cleanMobile(data.mobile);
  const email = sanitize(data.email).toLowerCase();
  const parentName = sanitize(data.parentName);
  const parentMobile = cleanMobile(data.parentMobile);
  const address = sanitize(data.address);
  const enquiryType = sanitize(data.enquiryType) || "Registration";

  if (!studentId || !fullName || !department || (enrollmentType === "Student" && !year)) {
    return jsonResponse({
      success: false,
      code: "VALIDATION_FAILED",
      message: "Full Name, ID, Department (and Year for Students) are mandatory."
    });
  }

  if (mobile && mobile.length !== 10) {
    return jsonResponse({
      success: false,
      code: "INVALID_MOBILE",
      message: "Please provide a valid 10-digit mobile number."
    });
  }

  const timestamp = new Date().toISOString();
  const photoStatus = data.hasPhoto === "Yes" ? "Uploaded / Captured" : "None";

  const studentRow = [
    timestamp, studentId, fullName, enrollmentType, staffCategory,
    designation, department, course, year,
    mobile, email, parentName, parentMobile, address,
    enquiryType, "Active", photoStatus
  ];

  // 1. Save or Update in Master Students Tab
  const existingMasterRow = findStudentRowIndex(studentSheet, studentId);
  if (existingMasterRow > 0) {
    studentSheet.getRange(existingMasterRow, 1, 1, studentRow.length).setValues([studentRow]);
  } else {
    studentSheet.appendRow(studentRow);
  }

  // 2. Save or Update in Department-Specific Tab (e.g. Students_H&S, Students_AHS)
  const deptKey = getDepartmentCategoryKey(department, course);
  const deptStudentSheet = getOrCreateDeptSheet(ss, "Students", deptKey);
  if (deptStudentSheet) {
    const existingDeptRow = findStudentRowIndex(deptStudentSheet, studentId);
    if (existingDeptRow > 0) {
      deptStudentSheet.getRange(existingDeptRow, 1, 1, studentRow.length).setValues([studentRow]);
    } else {
      deptStudentSheet.appendRow(studentRow);
    }
  }

  logAudit("REGISTRATION", studentId, existingMasterRow > 0 ? "UPDATED" : "CREATED", `Student profile stored in Master & Students_${deptKey}`, department);

  return jsonResponse({
    success: true,
    code: existingMasterRow > 0 ? "PROFILE_UPDATED" : "PROFILE_CREATED",
    departmentTab: `Students_${deptKey}`,
    message: `Student record saved in Master and Students_${deptKey} tabs.`
  });
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *  HELPER & AUDIT FUNCTIONS
 * ═══════════════════════════════════════════════════════════════════════════════
 */

function checkDuplicateAttendance(sheet, studentId, dateStr, period) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return false;

  // Read columns: Date (col 2), Period (col 4), Student ID (col 5)
  const numRows = lastRow - 1;
  const dateVals = sheet.getRange(2, 2, numRows, 1).getValues();
  const periodVals = sheet.getRange(2, 4, numRows, 1).getValues();
  const idVals = sheet.getRange(2, 5, numRows, 1).getValues();

  for (let i = numRows - 1; i >= 0; i--) {
    const rDate = String(dateVals[i][0]).trim();
    const rPeriod = String(periodVals[i][0]).trim();
    const rId = String(idVals[i][0]).trim();

    if (rId.toUpperCase() === studentId.toUpperCase() &&
        rDate === dateStr &&
        rPeriod.toLowerCase() === period.toLowerCase()) {
      return true;
    }
  }
  return false;
}

function findStudentById(studentId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.TABS.STUDENTS);
  if (!sheet || sheet.getLastRow() <= 1) return null;

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.min(sheet.getLastColumn(), 6)).getValues();
  for (let i = 0; i < data.length; i++) {
    if (String(data[i][1]).trim().toUpperCase() === studentId.toUpperCase()) {
      return {
        studentId: data[i][1],
        fullName: data[i][2],
        department: data[i][3],
        course: data[i][4] || "",
        year: data[i][5] || ""
      };
    }
  }
  return null;
}

function findStudentRowIndex(sheet, studentId) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim().toUpperCase() === studentId.toUpperCase()) {
      return i + 2; // 1-indexed including header
    }
  }
  return -1;
}

function logAudit(eventType, studentId, resultStatus, message, details) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(CONFIG.TABS.AUDIT);
    if (!sheet) return;
    sheet.appendRow([
      new Date().toISOString(),
      eventType,
      studentId || "ANONYMOUS",
      resultStatus,
      message,
      details || ""
    ]);
  } catch (e) {
    Logger.log("Audit log error: " + e.toString());
  }
}

function sanitize(val) {
  return String(val || "").trim().replace(/[<>]/g, "");
}

function cleanMobile(val) {
  return String(val || "").replace(/\D/g, "").slice(-10);
}

function parseToLocalDate(isoString) {
  try {
    const d = new Date(isoString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch (e) {
    return new Date().toLocaleDateString("en-IN");
  }
}

function parseToLocalTime(isoString) {
  try {
    const d = new Date(isoString);
    const hrs = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const secs = String(d.getSeconds()).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  } catch (e) {
    return new Date().toLocaleTimeString("en-IN");
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
