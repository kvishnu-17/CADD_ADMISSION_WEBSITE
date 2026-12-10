"use strict";

const SAP_CONFIG = {
  serviceRoot: "http://scm-s4hana01.mscg.local:8001/sap/opu/odata/sap/ZCADD_ADMISSION_SRV/",
  entitySet: "AdmissionSet",
  // Confirm these generated OData property names and the entity type in $metadata.
  entityType: "ZCADD_ADMISSION_SRV.Admission",
  fields: {
    studentId: "StudentId",
    studentName: "StudentName",
    education: "Education",
    phoneNumber: "PhoneNumber",
    parentPhoneNumber: "ParentPhoneNumber",
    course: "Course",
    courseFees: "CourseFees",
    duration: "Duration",
    classTiming: "ClassTiming",
    paidAmount: "PaidAmount",
    balanceAmount: "BalanceAmount"
  },
  keyField: "StudentId"
};

const BACKGROUND_VIDEO_CONFIG = {
  rotationIntervalMs: 8000,
  transitionMs: 750,
  media: {
    computerLab: "assets/videos/computer-lab-students.mp4",
    studentClassroom: "assets/videos/student-admission-classroom.mp4",
    cadDesign: "assets/videos/cad-3d-design.mp4",
    reportsOffice: "assets/videos/data-reports-office.mp4"
  },
  groups: {
    homeDashboard: ["computerLab", "studentClassroom"],
    studentAdmission: ["studentClassroom", "computerLab"],
    courseDetails: ["cadDesign", "computerLab"],
    studentManagement: ["computerLab", "reportsOffice"],
    reportsDashboard: ["reportsOffice", "computerLab"]
  }
};

const DEMO_STORAGE_KEY = "caddAdmissionDemoStudents";

const state = {
  students: [],
  editingId: null,
  deleteCandidate: null,
  csrfToken: null,
  csrfFetchedAt: 0,
  requestInProgress: false,
  storageAvailable: false
};

const elements = {
  status: document.getElementById("backendStatus"),
  statusText: document.getElementById("backendStatusText"),
  tbody: document.getElementById("studentTableBody"),
  emptyState: document.getElementById("emptyState"),
  emptyTitle: document.getElementById("emptyTitle"),
  emptyMessage: document.getElementById("emptyMessage"),
  form: document.getElementById("admissionForm"),
  formTitle: document.getElementById("formTitle"),
  formNotice: document.getElementById("formNotice"),
  submitButton: document.getElementById("submitButton"),
  cancelEditButton: document.getElementById("cancelEditButton"),
  search: document.getElementById("studentSearch"),
  course: document.getElementById("course"),
  customCourseField: document.getElementById("customCourseField"),
  customCourse: document.getElementById("customCourse"),
  fees: document.getElementById("courseFees"),
  paid: document.getElementById("paidAmount"),
  balance: document.getElementById("balanceAmount"),
  deleteModal: document.getElementById("deleteModal"),
  confirmDeleteButton: document.getElementById("confirmDeleteButton"),
  menuToggle: document.getElementById("menuToggle"),
  sidebar: document.getElementById("sidebar"),
  backgroundVideo: document.getElementById("dashboardBackgroundVideo"),
  videoBackdrop: document.getElementById("videoBackdrop")
};

let activeVideoGroup = null;
let activeVideoIndex = -1;
let videoRotationTimer = null;
let videoSwitchTimer = null;
let videoGeneration = 0;
const failedVideoSources = new Set();

const formFieldIds = [
  "studentId", "studentName", "education", "phoneNumber", "parentPhoneNumber",
  "course", "duration", "classTiming", "courseFees", "paidAmount"
];

function serviceUrl(path) {
  return SAP_CONFIG.serviceRoot + path;
}

function setBackendStatus(status, message) {
  elements.status.classList.remove("connected", "disconnected");
  if (status) elements.status.classList.add(status);
  elements.statusText.textContent = message;
}

function setDemoStatus() {
  elements.status.classList.remove("connected", "disconnected");
  elements.status.classList.add("demo-mode");
  elements.statusText.textContent = "DEMO MODE";
}

function stopBackgroundVideoTimers() {
  window.clearTimeout(videoRotationTimer);
  window.clearTimeout(videoSwitchTimer);
  videoRotationTimer = null;
  videoSwitchTimer = null;
}

function canLoadBackgroundVideo(source) {
  if (window.location.protocol === "file:") return Promise.resolve(false);
  return fetch(source, { method: "HEAD", cache: "no-store" }).then(function (response) {
    return response.ok;
  }).catch(function () {
    return false;
  });
}

function showNextBackgroundVideo(groupName, fadeOut) {
  const video = elements.backgroundVideo;
  const mediaNames = BACKGROUND_VIDEO_CONFIG.groups[groupName] || [];
  stopBackgroundVideoTimers();
  const generation = ++videoGeneration;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !mediaNames.length) {
    video.pause();
    video.classList.remove("is-visible");
    elements.videoBackdrop.classList.add("video-unavailable");
    return;
  }

  let nextIndex = activeVideoIndex;
  let source = "";
  for (let attempt = 0; attempt < mediaNames.length; attempt += 1) {
    nextIndex = (nextIndex + 1) % mediaNames.length;
    const candidate = BACKGROUND_VIDEO_CONFIG.media[mediaNames[nextIndex]];
    if (candidate && !failedVideoSources.has(candidate)) {
      source = candidate;
      break;
    }
  }

  if (!source) {
    video.pause();
    video.classList.remove("is-visible");
    elements.videoBackdrop.classList.add("video-unavailable");
    return;
  }

  activeVideoIndex = nextIndex;
  video.classList.remove("is-visible");
  video.pause();
  videoSwitchTimer = window.setTimeout(function () {
    if (generation !== videoGeneration) return;

    canLoadBackgroundVideo(source).then(function (isAvailable) {
      if (generation !== videoGeneration) return;
      if (!isAvailable) {
        failedVideoSources.add(source);
        showNextBackgroundVideo(activeVideoGroup, false);
        return;
      }

      video.oncanplay = function () {
        if (generation !== videoGeneration) return;
        video.play().then(function () {
          if (generation !== videoGeneration) {
            video.pause();
            return;
          }
          elements.videoBackdrop.classList.remove("video-unavailable");
          video.classList.add("is-visible");
          videoRotationTimer = window.setTimeout(function () {
            showNextBackgroundVideo(activeVideoGroup, true);
          }, Math.max(0, BACKGROUND_VIDEO_CONFIG.rotationIntervalMs - BACKGROUND_VIDEO_CONFIG.transitionMs));
        }).catch(function () {
          if (generation !== videoGeneration) return;
          failedVideoSources.add(source);
          showNextBackgroundVideo(activeVideoGroup, false);
        });
      };

      video.onerror = function () {
        if (generation !== videoGeneration) return;
        failedVideoSources.add(source);
        showNextBackgroundVideo(activeVideoGroup, false);
      };
      video.src = source;
      video.load();
    });
  }, fadeOut ? BACKGROUND_VIDEO_CONFIG.transitionMs : 0);
}

function setBackgroundVideoGroup(groupName) {
  if (!BACKGROUND_VIDEO_CONFIG.groups[groupName]) return;
  if (activeVideoGroup === groupName) return;
  activeVideoGroup = groupName;
  activeVideoIndex = -1;
  showNextBackgroundVideo(groupName, false);
}

function activateNavigationLink(link) {
  document.querySelectorAll(".nav-link").forEach(function (item) {
    item.classList.toggle("active", item === link);
  });
  document.getElementById("currentPageLabel").textContent = link.textContent.trim().replace(/\s+/g, " ");
  setBackgroundVideoGroup(link.dataset.videoGroup);
}

function errorMessageFromResponse(response, body) {
  if (body && body.error && body.error.message) {
    const message = body.error.message.value || body.error.message;
    return typeof message === "string" ? message : JSON.stringify(message);
  }
  if (body && body.error_description) return body.error_description;
  if (response.status === 401 || response.status === 403) {
    return "SAP authentication failed or access was denied. Sign in to SAP and check service authorizations.";
  }
  return "SAP returned HTTP " + response.status + (response.statusText ? " (" + response.statusText + ")" : "") + ".";
}

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function sapRequest(path, options) {
  let response;
  try {
    response = await fetch(serviceUrl(path), Object.assign({
      credentials: "include",
      headers: { Accept: "application/json" }
    }, options || {}));
  } catch (error) {
    setBackendStatus("disconnected", "Backend unavailable");
    throw new Error("Cannot reach SAP. Check that the SAP server is available and that its CORS and network settings allow this website.");
  }

  if (!response.ok) {
    const body = await readResponseBody(response);
    if (response.status === 401 || response.status === 403) {
      setBackendStatus("disconnected", "Authentication required");
    }
    throw new Error(errorMessageFromResponse(response, body));
  }
  return response;
}

async function fetchCsrfToken(forceRefresh) {
  const stillFresh = state.csrfToken && Date.now() - state.csrfFetchedAt < 10 * 60 * 1000;
  if (!forceRefresh && stillFresh) return state.csrfToken;
  const response = await sapRequest(SAP_CONFIG.entitySet + "?$top=0&$format=json", {
    method: "GET",
    headers: { Accept: "application/json", "X-CSRF-Token": "Fetch" }
  });
  const token = response.headers.get("X-CSRF-Token");
  if (!token) {
    throw new Error("SAP did not return a CSRF token. Check Gateway CSRF handling and CORS exposure of the X-CSRF-Token response header.");
  }
  state.csrfToken = token;
  state.csrfFetchedAt = Date.now();
  return token;
}

async function sapWrite(method, path, payload, retryToken) {
  const token = await fetchCsrfToken(Boolean(retryToken));
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-CSRF-Token": token
  };
  if (method === "POST") headers["X-Requested-With"] = "XMLHttpRequest";
  let response;
  try {
    response = await fetch(serviceUrl(path), {
      method,
      credentials: "include",
      headers,
      body: payload ? JSON.stringify(payload) : undefined
    });
  } catch (error) {
    setBackendStatus("disconnected", "Backend unavailable");
    throw new Error("Cannot reach SAP. Check that the SAP server is available and that its CORS and network settings allow this website.");
  }

  if ((response.status === 403 || response.status === 419) && !retryToken) {
    const body = await readResponseBody(response);
    if (body && body.error && body.error.code && !/csrf|token/i.test(body.error.code)) {
      throw new Error(errorMessageFromResponse(response, body));
    }
    state.csrfToken = null;
    return sapWrite(method, path, payload, true);
  }
  if (!response.ok) {
    const body = await readResponseBody(response);
    if (response.status === 401 || response.status === 403) {
      setBackendStatus("disconnected", "Authentication required");
    }
    throw new Error(errorMessageFromResponse(response, body));
  }
  return response;
}

function unwrapCollection(body) {
  if (body && body.d && Array.isArray(body.d.results)) return body.d.results;
  if (body && body.d && Array.isArray(body.d)) return body.d;
  if (body && Array.isArray(body.value)) return body.value;
  return [];
}

function normalizeStudent(raw) {
  const normalized = {};
  Object.keys(SAP_CONFIG.fields).forEach(function (key) {
    const property = SAP_CONFIG.fields[key];
    normalized[key] = raw[property] !== undefined && raw[property] !== null ? raw[property] : "";
  });
  normalized.studentId = String(normalized.studentId);
  normalized.courseFees = numberOrZero(normalized.courseFees);
  normalized.paidAmount = numberOrZero(normalized.paidAmount);
  normalized.balanceAmount = numberOrZero(normalized.balanceAmount);
  return normalized;
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeDemoStudent(raw) {
  if (!raw || typeof raw !== "object" || !raw.studentId || !raw.studentName) {
    throw new Error("Saved demo records are invalid. Clear the browser's demo storage or repair the stored records.");
  }
  const student = {
    studentId: String(raw.studentId),
    studentName: String(raw.studentName),
    education: String(raw.education || ""),
    phoneNumber: String(raw.phoneNumber || ""),
    parentPhoneNumber: String(raw.parentPhoneNumber || ""),
    course: String(raw.course || ""),
    courseFees: numberOrZero(raw.courseFees),
    duration: String(raw.duration || ""),
    classTiming: String(raw.classTiming || ""),
    paidAmount: numberOrZero(raw.paidAmount)
  };
  student.balanceAmount = Math.round((student.courseFees - student.paidAmount) * 100) / 100;
  return student;
}

function persistDemoStudents(students) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(students));
    state.students = students;
    state.storageAvailable = true;
  } catch (error) {
    throw new Error("Could not save demo records in this browser. Check localStorage availability and free storage space.");
  }
}

async function loadStudents() {
  setDemoStatus();
  try {
    const stored = localStorage.getItem(DEMO_STORAGE_KEY);
    const records = stored === null ? [] : JSON.parse(stored);
    if (!Array.isArray(records)) {
      throw new Error("Saved demo records are invalid. Clear the browser's demo storage or repair the stored records.");
    }
    state.students = records.map(normalizeDemoStudent);
    state.storageAvailable = true;
    renderStudents();
    return true;
  } catch (error) {
    state.students = [];
    state.storageAvailable = false;
    renderStudents();
    showToast(error instanceof SyntaxError
      ? "Saved demo data could not be read because its browser storage is malformed."
      : error.message, "error");
    return false;
  }
}

async function loadSapStudents() {
  setBackendStatus("", "Connecting to SAP");
  try {
    const response = await sapRequest(SAP_CONFIG.entitySet + "?$format=json", {
      method: "GET",
      headers: { Accept: "application/json" }
    });
    const body = await readResponseBody(response);
    state.students = unwrapCollection(body).map(normalizeStudent);
    setBackendStatus("connected", "Connected to SAP");
    renderStudents();
    return true;
  } catch (error) {
    state.students = [];
    renderStudents();
    setBackendStatus("disconnected", "Backend unavailable");
    showToast(error.message, "error");
    return false;
  }
}

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
  });
}

function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || "?").slice(0, 2)).toUpperCase();
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(numberOrZero(value));
}

function formatTableCurrency(value) {
  return formatCurrency(value).replace(/\s/g, "");
}

function updateSummary() {
  const totals = state.students.reduce(function (sum, student) {
    sum.fees += student.courseFees;
    sum.paid += student.paidAmount;
    sum.balance += student.balanceAmount;
    return sum;
  }, { fees: 0, paid: 0, balance: 0 });

  document.getElementById("totalStudents").textContent = state.students.length.toLocaleString("en-IN");
  document.getElementById("totalFees").textContent = formatCurrency(totals.fees);
  document.getElementById("totalPaid").textContent = formatCurrency(totals.paid);
  document.getElementById("totalBalance").textContent = formatCurrency(totals.balance);
  document.getElementById("navStudentCount").textContent = state.students.length > 99 ? "99+" : String(state.students.length);
}

function renderStudents() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  const students = state.students.filter(function (student) {
    return !query || student.studentId.toLocaleLowerCase().includes(query) ||
      String(student.studentName).toLocaleLowerCase().includes(query);
  });
  updateSummary();
  document.getElementById("resultCount").textContent = students.length + (students.length === 1 ? " student" : " students");
  document.getElementById("tableFooterText").textContent = "Showing " + students.length + " of " + state.students.length + " students";
  elements.tbody.innerHTML = students.map(function (student) {
    const due = student.balanceAmount > 0;
    return '<tr>' +
      '<td><div class="student-cell"><span class="student-avatar">' + escapeHtml(initials(student.studentName)) + '</span><span class="student-details"><strong>' + escapeHtml(student.studentName) + '</strong><span>' + escapeHtml(student.studentId) + '</span></span></div></td>' +
      '<td><span class="course-pill" title="' + escapeHtml(student.course) + '">' + escapeHtml(student.course || "—") + '</span></td>' +
      '<td>' + escapeHtml(student.education || "—") + '</td>' +
      '<td>' + escapeHtml(student.phoneNumber || "—") + '</td>' +
      '<td>' + escapeHtml(student.parentPhoneNumber || "—") + '</td>' +
      '<td>' + escapeHtml(student.duration || "—") + '</td>' +
      '<td>' + escapeHtml(student.classTiming || "—") + '</td>' +
      '<td class="money-cell">' + escapeHtml(formatTableCurrency(student.courseFees)) + '</td>' +
      '<td class="money-cell">' + escapeHtml(formatTableCurrency(student.paidAmount)) + '</td>' +
      '<td class="money-cell ' + (due ? "balance-due" : "balance-clear") + '">' + escapeHtml(formatTableCurrency(student.balanceAmount)) + '</td>' +
      '<td><div class="actions-cell"><button class="row-action" type="button" data-action="edit" data-id="' + escapeHtml(student.studentId) + '" aria-label="Edit ' + escapeHtml(student.studentName) + '" title="Edit student"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/></svg></button><button class="row-action delete" type="button" data-action="delete" data-id="' + escapeHtml(student.studentId) + '" aria-label="Delete ' + escapeHtml(student.studentName) + '" title="Delete student"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg></button></div></td>' +
      '</tr>';
  }).join("");

  const noStudents = students.length === 0;
  elements.emptyState.classList.toggle("visible", noStudents);
  if (noStudents && query) {
    elements.emptyTitle.textContent = "No matching students";
    elements.emptyMessage.textContent = "Try another student ID or name.";
    document.getElementById("emptyAddButton").hidden = true;
  } else {
    elements.emptyTitle.textContent = state.students.length ? "No matching students" : "No student records yet";
    elements.emptyMessage.textContent = state.students.length
      ? "Try another student ID or name."
      : "Add a new admission to get started. Demo records stay in this browser, not SAP.";
    document.getElementById("emptyAddButton").hidden = state.students.length > 0;
  }
}

function buildPayload() {
  const selectedCourse = elements.course.value === "Other" ? elements.customCourse.value.trim() : elements.course.value;
  const values = {
    studentId: document.getElementById("studentId").value.trim(),
    studentName: document.getElementById("studentName").value.trim(),
    education: document.getElementById("education").value.trim(),
    phoneNumber: document.getElementById("phoneNumber").value.trim(),
    parentPhoneNumber: document.getElementById("parentPhoneNumber").value.trim(),
    course: selectedCourse,
    duration: document.getElementById("duration").value.trim(),
    classTiming: document.getElementById("classTiming").value.trim(),
    courseFees: numberOrZero(elements.fees.value),
    paidAmount: numberOrZero(elements.paid.value)
  };
  values.balanceAmount = Math.round((values.courseFees - values.paidAmount) * 100) / 100;
  const payload = { __metadata: { type: SAP_CONFIG.entityType } };
  Object.keys(SAP_CONFIG.fields).forEach(function (key) {
    payload[SAP_CONFIG.fields[key]] = values[key];
  });
  return { values, payload };
}

function validateForm(values) {
  elements.form.querySelectorAll("[aria-invalid='true']").forEach(function (input) {
    input.removeAttribute("aria-invalid");
  });
  let firstInvalid = null;
  formFieldIds.forEach(function (id) {
    const input = document.getElementById(id);
    if (input.required && !String(input.value).trim()) {
      input.setAttribute("aria-invalid", "true");
      firstInvalid = firstInvalid || input;
    }
  });
  if (elements.course.value === "Other" && !elements.customCourse.value.trim()) {
    elements.customCourse.setAttribute("aria-invalid", "true");
    firstInvalid = firstInvalid || elements.customCourse;
  }
  const phonePattern = /^\+?[0-9][0-9\s().-]{6,18}[0-9]$/;
  ["phoneNumber", "parentPhoneNumber"].forEach(function (key) {
    const input = document.getElementById(key);
    if (input.value.trim() && !phonePattern.test(input.value.trim())) {
      input.setAttribute("aria-invalid", "true");
      firstInvalid = firstInvalid || input;
    }
  });
  if (values.courseFees < 0 || values.paidAmount < 0) {
    [elements.fees, elements.paid].filter(function (input) { return Number(input.value) < 0; }).forEach(function (input) {
      input.setAttribute("aria-invalid", "true");
      firstInvalid = firstInvalid || input;
    });
  }
  if (values.paidAmount > values.courseFees) {
    elements.paid.setAttribute("aria-invalid", "true");
    firstInvalid = firstInvalid || elements.paid;
  }
  if (firstInvalid) {
    firstInvalid.focus();
    showFormNotice("Check the highlighted fields. Enter valid phone numbers and ensure paid amount does not exceed course fees.", "error");
    return false;
  }
  return true;
}

function showFormNotice(message, type) {
  elements.formNotice.textContent = message;
  elements.formNotice.classList.toggle("success", type === "success");
  elements.formNotice.hidden = false;
}

function clearFormNotice() {
  elements.formNotice.hidden = true;
  elements.formNotice.textContent = "";
  elements.formNotice.classList.remove("success");
}

async function saveAdmission(event) {
  event.preventDefault();
  if (state.requestInProgress) return;
  const { values } = buildPayload();
  if (!validateForm(values)) return;
  if (!state.storageAvailable) {
    showFormNotice("Browser storage is unavailable or the saved demo data could not be read. Records were not changed.", "error");
    return;
  }
  if (!state.editingId && state.students.some(function (student) { return student.studentId === values.studentId; })) {
    showFormNotice("A student with this ID already exists. Use a unique Student ID.", "error");
    document.getElementById("studentId").focus();
    return;
  }

  state.requestInProgress = true;
  elements.submitButton.disabled = true;
  elements.submitButton.querySelector("span").textContent = state.editingId ? "Updating..." : "Saving...";
  try {
    const updatedStudents = state.students.slice();
    if (state.editingId) {
      const editingIndex = updatedStudents.findIndex(function (student) { return student.studentId === state.editingId; });
      if (editingIndex < 0) throw new Error("This student could not be found in the current demo records. Refresh the directory and try again.");
      updatedStudents[editingIndex] = values;
    } else {
      updatedStudents.push(values);
    }
    const wasEditing = Boolean(state.editingId);
    persistDemoStudents(updatedStudents);
    resetForm();
    renderStudents();
    showToast(wasEditing ? "Student admission updated successfully." : "Student admission saved successfully.", "success");
  } catch (error) {
    showFormNotice(error.message, "error");
    showToast(error.message, "error");
  } finally {
    state.requestInProgress = false;
    elements.submitButton.disabled = false;
    elements.submitButton.querySelector("span").textContent = state.editingId ? "Update admission" : "Save admission";
  }
}

function entityPath(id) {
  const escapedKey = String(id).replace(/'/g, "''");
  return SAP_CONFIG.entitySet + "('" + encodeURIComponent(escapedKey).replace(/%27/gi, "'") + "')";
}

function startEditing(id) {
  const student = state.students.find(function (item) { return item.studentId === id; });
  if (!student) return;
  clearFormNotice();
  state.editingId = student.studentId;
  formFieldIds.forEach(function (fieldId) {
    const input = document.getElementById(fieldId);
    const key = fieldId;
    if (student[key] !== undefined) input.value = student[key];
  });
  const standardCourses = ["SAP ABAP", "SAP BTP", "Python", "Java", "Web Development", "Data Analytics"];
  if (standardCourses.includes(student.course)) {
    elements.course.value = student.course;
    elements.customCourse.value = "";
  } else {
    elements.course.value = "Other";
    elements.customCourse.value = student.course;
  }
  elements.customCourseField.hidden = elements.course.value !== "Other";
  elements.customCourse.required = elements.course.value === "Other";
  elements.balance.value = (student.courseFees - student.paidAmount).toFixed(2);
  document.getElementById("studentId").readOnly = true;
  elements.formTitle.textContent = "Edit student admission";
  elements.submitButton.querySelector("span").textContent = "Update admission";
  elements.cancelEditButton.hidden = false;
  document.getElementById("admission").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetForm() {
  state.editingId = null;
  elements.form.reset();
  elements.paid.value = "0";
  elements.balance.value = "0";
  document.getElementById("studentId").readOnly = false;
  elements.customCourseField.hidden = true;
  elements.customCourse.required = false;
  elements.formTitle.textContent = "Register a student";
  elements.submitButton.querySelector("span").textContent = "Save admission";
  elements.cancelEditButton.hidden = true;
  clearFormNotice();
}

function showDeleteConfirmation(student) {
  state.deleteCandidate = student;
  document.getElementById("deleteStudentName").textContent = student.studentName + " (" + student.studentId + ")";
  elements.deleteModal.hidden = false;
  elements.confirmDeleteButton.focus();
}

async function deleteStudent() {
  const student = state.deleteCandidate;
  if (!student || state.requestInProgress) return;
  state.requestInProgress = true;
  elements.confirmDeleteButton.disabled = true;
  elements.confirmDeleteButton.textContent = "Deleting...";
  try {
    if (!state.storageAvailable) {
      throw new Error("Browser storage is unavailable. The demo record was not deleted.");
    }
    persistDemoStudents(state.students.filter(function (record) {
      return record.studentId !== student.studentId;
    }));
    elements.deleteModal.hidden = true;
    state.deleteCandidate = null;
    renderStudents();
    showToast("Student record deleted successfully.", "success");
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    state.requestInProgress = false;
    elements.confirmDeleteButton.disabled = false;
    elements.confirmDeleteButton.textContent = "Delete record";
  }
}

function showToast(message, type) {
  const toast = document.createElement("div");
  toast.className = "toast" + (type === "error" ? " error" : "");
  const icon = document.createElement("span");
  icon.className = "toast-icon";
  icon.innerHTML = type === "error"
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = message;
  toast.append(icon, text);
  document.getElementById("toastRegion").appendChild(toast);
  window.setTimeout(function () { toast.remove(); }, 6000);
}

function updateBalance() {
  const fees = numberOrZero(elements.fees.value);
  const paid = numberOrZero(elements.paid.value);
  elements.balance.value = (Math.round((fees - paid) * 100) / 100).toFixed(2);
}

function goToAdmission() {
  resetForm();
  setBackgroundVideoGroup("studentAdmission");
  document.getElementById("admission").scrollIntoView({ behavior: "smooth", block: "start" });
  window.setTimeout(function () { document.getElementById("studentId").focus(); }, 350);
}

function bindEvents() {
  elements.form.addEventListener("submit", saveAdmission);
  elements.search.addEventListener("input", renderStudents);
  elements.fees.addEventListener("input", updateBalance);
  elements.paid.addEventListener("input", updateBalance);
  elements.course.addEventListener("change", function () {
    const isOther = elements.course.value === "Other";
    elements.customCourseField.hidden = !isOther;
    elements.customCourse.required = isOther;
    if (!isOther) elements.customCourse.removeAttribute("aria-invalid");
    else elements.customCourse.focus();
  });
  elements.cancelEditButton.addEventListener("click", resetForm);
  document.getElementById("newAdmissionButton").addEventListener("click", goToAdmission);
  document.getElementById("emptyAddButton").addEventListener("click", goToAdmission);
  document.getElementById("refreshButton").addEventListener("click", loadStudents);
  elements.tbody.addEventListener("click", function (event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const student = state.students.find(function (item) { return item.studentId === button.dataset.id; });
    if (!student) return;
    if (button.dataset.action === "edit") startEditing(student.studentId);
    if (button.dataset.action === "delete") showDeleteConfirmation(student);
  });
  elements.confirmDeleteButton.addEventListener("click", deleteStudent);
  document.getElementById("cancelDeleteButton").addEventListener("click", function () {
    elements.deleteModal.hidden = true;
    state.deleteCandidate = null;
  });
  elements.deleteModal.addEventListener("click", function (event) {
    if (event.target === elements.deleteModal) {
      elements.deleteModal.hidden = true;
      state.deleteCandidate = null;
    }
  });
  elements.menuToggle.addEventListener("click", function () {
    const open = elements.sidebar.classList.toggle("open");
    elements.menuToggle.setAttribute("aria-expanded", String(open));
  });
  elements.sidebar.addEventListener("click", function (event) {
    if (event.target.closest(".nav-link") && window.innerWidth <= 700) {
      elements.sidebar.classList.remove("open");
      elements.menuToggle.setAttribute("aria-expanded", "false");
    }
  });
  document.querySelectorAll(".nav-link").forEach(function (link) {
    link.addEventListener("click", function () {
      activateNavigationLink(link);
    });
  });
  window.addEventListener("hashchange", function () {
    const activeLink = Array.from(document.querySelectorAll(".nav-link")).find(function (link) {
      return link.hash === window.location.hash;
    });
    if (activeLink) activateNavigationLink(activeLink);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopBackgroundVideoTimers();
      videoGeneration += 1;
      elements.backgroundVideo.pause();
    } else {
      showNextBackgroundVideo(activeVideoGroup, false);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      elements.deleteModal.hidden = true;
      state.deleteCandidate = null;
      elements.sidebar.classList.remove("open");
      elements.menuToggle.setAttribute("aria-expanded", "false");
    }
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      elements.search.focus();
    }
  });
}

document.getElementById("currentYear").textContent = String(new Date().getFullYear());
bindEvents();
setBackgroundVideoGroup("homeDashboard");
updateBalance();
renderStudents();
loadStudents();
