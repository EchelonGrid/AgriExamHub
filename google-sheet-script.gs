/**
 * Agri Exam Hub — Google Sheet Score Logger
 *
 * Setup (takes ~2 minutes):
 * 1. Create a blank Google Sheet at https://sheets.google.com
 * 2. Click Extensions → Apps Script
 * 3. Delete any default code, paste this entire file, and click Save
 * 4. Click Deploy → New deployment
 *    - Type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Click Deploy, authorize once, and copy the Web App URL (ends with /exec)
 * 6. Paste that URL into js/config.js as SCORE_ENDPOINT and push to GitHub
 */

const SHEET_NAME = 'Results';
const HEADERS = [
  'Timestamp (BD)',
  'Exam Title',
  'Set ID',
  'Total Score',
  'Correct',
  'Wrong',
  'Skipped',
  'Negative Penalty',
  'Accuracy (%)',
  'Time Taken',
  'Timed Out',
  'Biology',
  'Physics',
  'Chemistry',
  'Higher Math',
  'English',
];

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const sheet = getOrCreateSheet();
    const bdTime = Utilities.formatDate(new Date(), 'Asia/Dhaka', 'yyyy-MM-dd hh:mm:ss a');
    const subjects = data.subjects || {};

    sheet.appendRow([
      bdTime,
      data.examTitle || '',
      data.setId || '',
      Number(data.totalScore ?? 0).toFixed(2),
      data.correct ?? 0,
      data.wrong ?? 0,
      data.skipped ?? 0,
      Number(data.negativeMarks ?? 0).toFixed(2),
      data.accuracy ?? 0,
      data.timeTaken || '',
      data.timedOut ? 'Yes' : 'No',
      subjects.biology ?? '',
      subjects.physics ?? '',
      subjects.chemistry ?? '',
      subjects.math ?? '',
      subjects.english ?? '',
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService
    .createTextOutput('Agri Exam Hub score logger is active.')
    .setMimeType(ContentService.MimeType.TEXT);
}
