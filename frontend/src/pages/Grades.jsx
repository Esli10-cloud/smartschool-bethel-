import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, BookOpen, BarChart3, FileText, Calendar, ClipboardList, Download } from "lucide-react";

const PERIOD_GROUPS = {
  trimestre: [
    { value: "T1", label: "1er Trimestre" },
    { value: "T2", label: "2ème Trimestre" },
    { value: "T3", label: "3ème Trimestre" },
  ],
  semestre: [
    { value: "S1", label: "1er Semestre" },
    { value: "S2", label: "2ème Semestre" },
  ],
};

const ALL_PERIODS = [...PERIOD_GROUPS.trimestre, ...PERIOD_GROUPS.semestre];

const getPeriodCycle = (period) => (["S1", "S2"].includes(period) ? "semestre" : "trimestre");
const getPeriodLabel = (period) => ALL_PERIODS.find((p) => p.value === period)?.label || period;

const isTechnicalClass = (className = "") => {
  const normalized = className.toUpperCase();

  if (normalized.includes("ENSEIGNEMENT GÉNÉRAL") || normalized.includes("ENSEIGNEMENT GENERAL")) {
    return false;
  }

  return (
    normalized.includes("BEP") ||
    normalized.includes("CAP") ||
    normalized.includes("BT") ||
    normalized.includes("BAC PRO") ||
    normalized.includes("BAC-PRO") ||
    normalized.includes("GÉNIE") ||
    normalized.includes("GENIE") ||
    normalized.includes("TECH") ||
    normalized.includes("G2") ||
    normalized.includes("F2") ||
    normalized.includes("COMPTABILITÉ") ||
    normalized.includes("COMPTABILITE") ||
    normalized.includes("ÉLECTRONIQUE") ||
    normalized.includes("ELECTRONIQUE") ||
    normalized.includes("MÉCANIQUE") ||
    normalized.includes("MECANIQUE")
  );
};

const parseNote = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export default function Grades() {
  const [activeTab, setActiveTab] = useState("programmation");

  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [allClassGrades, setAllClassGrades] = useState([]);
  const [reportCards, setReportCards] = useState([]);
  const [absencesDraft, setAbsencesDraft] = useState({});
  const [isSavingAbsences, setIsSavingAbsences] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [printBlankSheet, setPrintBlankSheet] = useState(false);
  const [printAllClasses, setPrintAllClasses] = useState(false);
  const [printAllBulletins, setPrintAllBulletins] = useState(false);
  const [showSignSheet, setShowSignSheet] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState("S1");
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [notesData, setNotesData] = useState({});
  const [initialNotesSnapshot, setInitialNotesSnapshot] = useState("{}");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [studentBulletinData, setStudentBulletinData] = useState(null);

  const ACADEMIC_YEAR = "2026-2027";

  const fetchData = async () => {
    setLoading(true);
    const [studentsRes, subjectsRes, assignRes, teachersRes] = await Promise.all([
      supabase.from("students").select("*").order("nom", { ascending: true }),
      supabase.from("matieres").select("*").order("name", { ascending: true }),
      supabase.from("teacher_assignments").select("*"),
      supabase.from("enseignants").select("*"),
    ]);

    if (studentsRes.data) setStudents(studentsRes.data);
    if (subjectsRes.data) setSubjects(subjectsRes.data);
    if (assignRes.data) setAssignments(assignRes.data);
    if (teachersRes.data) setTeachers(teachersRes.data);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const classesList = useMemo(() => {
    const uniqueClasses = [...new Set(students.map((s) => s.classe).filter(Boolean))].sort();
    const cycle = getPeriodCycle(selectedPeriod);
    return uniqueClasses.filter((className) =>
      cycle === "semestre" ? isTechnicalClass(className) : !isTechnicalClass(className)
    );
  }, [students, selectedPeriod]);

  useEffect(() => {
    if (classesList.length === 0) {
      setSelectedClass("");
      setSelectedSubject("");
      setStudentBulletinData(null);
      setShowSignSheet(false);
      return;
    }
    if (!classesList.includes(selectedClass)) {
      setSelectedClass(classesList[0]);
      setSelectedSubject("");
      setStudentBulletinData(null);
      setShowSignSheet(false);
    }
  }, [classesList, selectedClass]);

  useEffect(() => {
    const fetchEvalsAndGrades = async () => {
      if (!selectedClass || !selectedPeriod) {
        setEvaluations([]);
        setAllClassGrades([]);
        setReportCards([]);
        return;
      }

      const [evalsRes, gradesRes, reportsRes] = await Promise.all([
        supabase
          .from("evaluations")
          .select("*")
          .eq("class_name", selectedClass)
          .eq("period", selectedPeriod)
          .eq("academic_year", ACADEMIC_YEAR),
        supabase
          .from("grades")
          .select("*")
          .eq("class_name", selectedClass)
          .eq("period", selectedPeriod)
          .eq("academic_year", ACADEMIC_YEAR),
        supabase
          .from("report_cards")
          .select("*")
          .eq("period", selectedPeriod)
          .eq("academic_year", ACADEMIC_YEAR),
      ]);

      if (evalsRes.data) setEvaluations(evalsRes.data);
      if (gradesRes.data) setAllClassGrades(gradesRes.data);
      if (reportsRes.data) setReportCards(reportsRes.data);
    };
    fetchEvalsAndGrades();
  }, [selectedClass, selectedPeriod, activeTab]);

  useEffect(() => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const nextDraft = {};
    classStudents.forEach((s) => {
      const rc = reportCards.find((r) => String(r.student_id) === String(s.id)) || {};
      const totalHours =
        rc.absence_heures ??
        Number(rc.absences_justifiees || 0) + Number(rc.absences_non_justifiees || 0);
      nextDraft[s.id] = {
        absence_heures: totalHours,
        conduite: rc.conduite || "Bonne",
      };
    });
    setAbsencesDraft(nextDraft);
  }, [reportCards, selectedClass, students]);

  const availableSubjects = assignments
    .filter((a) => a.class_name === selectedClass)
    .map((a) => {
      const subjectInfo = subjects.find((s) => String(s.id) === String(a.subject_id));
      const teacherInfo = teachers.find((t) => String(t.id) === String(a.teacher_id));
      const coef = Number(a.coefficient);
      return {
        ...a,
        subjectName: subjectInfo ? subjectInfo.name : "Inconnue",
        categorie: subjectInfo?.categorie || "Général",
        teacherName: teacherInfo ? `${teacherInfo.nom} ${teacherInfo.prenom}` : "Non assigné",
        coefficient: Number.isFinite(coef) && coef > 0 ? coef : 1,
      };
    });

  const currentSubjectInfo = availableSubjects.find(
    (s) => String(s.subject_id) === String(selectedSubject)
  );

  const confirmLeaveUnsaved = () => {
    if (!hasUnsavedChanges) return true;
    return window.confirm("Des notes ne sont pas enregistrées. Continuer sans enregistrer ?");
  };

  // --- PROGRAMMATION ---
  const handleSaveEvaluation = async (subjectId, teacherId, type, date) => {
    if (!date || !selectedClass) return;
    const { error } = await supabase.from("evaluations").upsert(
      [
        {
          class_name: selectedClass,
          subject_id: subjectId,
          teacher_id: teacherId,
          period: selectedPeriod,
          type_evaluation: type,
          date_evaluation: date,
          academic_year: ACADEMIC_YEAR,
        },
      ],
      { onConflict: "class_name, subject_id, period, type_evaluation, academic_year" }
    );

    if (!error) {
      const { data } = await supabase
        .from("evaluations")
        .select("*")
        .eq("class_name", selectedClass)
        .eq("period", selectedPeriod)
        .eq("academic_year", ACADEMIC_YEAR);
      if (data) setEvaluations(data);
    }
  };

  const getEvalDate = (subjectId, type) => {
    const ev = evaluations.find(
      (e) =>
        String(e.subject_id) === String(subjectId) &&
        e.type_evaluation === type &&
        e.class_name === selectedClass
    );
    return ev ? ev.date_evaluation : "";
  };

  // --- SAISIE DES NOTES ---
  useEffect(() => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) {
      setNotesData({});
      setInitialNotesSnapshot("{}");
      setHasUnsavedChanges(false);
      return;
    }
    const data = allClassGrades.filter((g) => String(g.subject_id) === String(selectedSubject));
    const formattedNotes = {};
    data.forEach((g) => {
      formattedNotes[g.student_id] = {
        note_1: g.note_1 ?? "",
        note_2: g.note_2 ?? "",
        note_3: g.note_3 ?? "",
      };
    });
    setNotesData(formattedNotes);
    setInitialNotesSnapshot(JSON.stringify(formattedNotes));
    setHasUnsavedChanges(false);
  }, [selectedClass, selectedSubject, selectedPeriod, allClassGrades]);

  const handleNoteChange = (studentId, field, value) => {
    let nextValue = "";
    if (value !== "") {
      let numValue = parseFloat(value);
      if (isNaN(numValue)) return;
      if (numValue > 20) numValue = 20;
      if (numValue < 0) numValue = 0;
      nextValue = numValue;
    }

    setNotesData((prev) => {
      const next = {
        ...prev,
        [studentId]: { ...(prev[studentId] || {}), [field]: nextValue },
      };
      setHasUnsavedChanges(JSON.stringify(next) !== initialNotesSnapshot);
      return next;
    });
  };

  const calculateMoyenne = (studentId) => {
    const notes = notesData[studentId] || {};
    const values = [notes.note_1, notes.note_2, notes.note_3]
      .map(parseNote)
      .filter((v) => v !== null);
    if (values.length === 0) return "";
    return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);
  };

  const handleSaveNotes = async () => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) return alert("Sélectionnez une matière.");
    setIsSaving(true);

    const gradesToUpsert = Object.keys(notesData)
      .map((studentId) => {
        const n = notesData[studentId] || {};
        const n1 = parseNote(n.note_1);
        const n2 = parseNote(n.note_2);
        const n3 = parseNote(n.note_3);
        return {
          student_id: studentId,
          subject_id: selectedSubject,
          class_name: selectedClass,
          period: selectedPeriod,
          academic_year: ACADEMIC_YEAR,
          note_1: n1,
          note_2: n2,
          note_3: n3,
        };
      })
      .filter((g) => g.note_1 !== null || g.note_2 !== null || g.note_3 !== null);

    if (gradesToUpsert.length === 0) {
      alert("Aucune note.");
      setIsSaving(false);
      return;
    }

    const { error } = await supabase
      .from("grades")
      .upsert(gradesToUpsert, { onConflict: "student_id, subject_id, period, academic_year" });

    if (error) {
      alert("Erreur : " + error.message);
    } else {
      alert("Notes enregistrées !");
      setInitialNotesSnapshot(JSON.stringify(notesData));
      setHasUnsavedChanges(false);
    }

    const { data: gradesData } = await supabase
      .from("grades")
      .select("*")
      .eq("class_name", selectedClass)
      .eq("period", selectedPeriod)
      .eq("academic_year", ACADEMIC_YEAR);
    if (gradesData) setAllClassGrades(gradesData);
    setIsSaving(false);
  };

  const handleDeleteStudentGrades = async (student) => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) return;

    const ok = window.confirm(
      `Supprimer les notes de ${student.nom} ${student.prenom} pour cette matière (${getPeriodLabel(selectedPeriod)}) ?`
    );
    if (!ok) return;

    setIsSaving(true);
    const { error } = await supabase
      .from("grades")
      .delete()
      .eq("student_id", student.id)
      .eq("subject_id", selectedSubject)
      .eq("class_name", selectedClass)
      .eq("period", selectedPeriod)
      .eq("academic_year", ACADEMIC_YEAR);

    if (error) {
      alert("Erreur lors de la suppression : " + error.message);
      setIsSaving(false);
      return;
    }

    setNotesData((prev) => {
      const next = { ...prev };
      delete next[student.id];
      setInitialNotesSnapshot((snap) => {
        const parsed = JSON.parse(snap || "{}");
        delete parsed[student.id];
        return JSON.stringify(parsed);
      });
      return next;
    });

    setAllClassGrades((prev) =>
      prev.filter(
        (g) =>
          !(
            String(g.student_id) === String(student.id) &&
            String(g.subject_id) === String(selectedSubject)
          )
      )
    );
    setHasUnsavedChanges(false);
    setIsSaving(false);
  };

  const handlePrintAllClassesSheets = () => {
    if (classesList.length === 0) return;
    setPrintAllClasses(true);
    setTimeout(() => {
      window.print();
      setPrintAllClasses(false);
    }, 150);
  };

  const handleExportCsv = () => {
    if (!selectedClass) return;
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const subjectLabel = currentSubjectInfo?.subjectName || "Toutes_matieres";

    const rows = [
      ["Annee", "Periode", "Classe", "Matiere", "Matricule", "Nom", "Prenom", "Note 1", "Note 2", "Note 3", "Moyenne"],
      ...classStudents.map((s) => {
        const n = notesData[s.id] || {};
        return [
          ACADEMIC_YEAR,
          selectedPeriod,
          selectedClass,
          subjectLabel,
          s.matricule || "",
          s.nom || "",
          s.prenom || "",
          printBlankSheet ? "" : (n.note_1 ?? ""),
          printBlankSheet ? "" : (n.note_2 ?? ""),
          printBlankSheet ? "" : (n.note_3 ?? ""),
          printBlankSheet ? "" : calculateMoyenne(s.id),
        ];
      }),
    ];

    const csv = rows
      .map((row) => row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(";"))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeClass = selectedClass.replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeSubj = subjectLabel.replace(/[^a-zA-Z0-9_-]/g, "_");
    link.href = url;
    link.download = `fiche_${safeClass}_${safeSubj}_${selectedPeriod}${printBlankSheet ? "_vierge" : ""}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- ABSENCE & CONDUITE ---
  const handleAbsenceFieldChange = (studentId, field, value) => {
    setAbsencesDraft((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { absence_heures: 0, conduite: "Bonne" }),
        [field]: field === "absence_heures" ? Math.max(0, parseFloat(value) || 0) : value,
      },
    }));
  };

  const handleResetAbsencesDraft = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const nextDraft = {};
    classStudents.forEach((s) => {
      const rc = reportCards.find((r) => String(r.student_id) === String(s.id)) || {};
      const totalHours =
        rc.absence_heures ??
        Number(rc.absences_justifiees || 0) + Number(rc.absences_non_justifiees || 0);
      nextDraft[s.id] = {
        absence_heures: totalHours,
        conduite: rc.conduite || "Bonne",
      };
    });
    setAbsencesDraft(nextDraft);
  };

  const handleSaveAllAbsences = async () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    if (classStudents.length === 0) return;

    setIsSavingAbsences(true);
    const rows = classStudents.map((s) => {
      const d = absencesDraft[s.id] || { absence_heures: 0, conduite: "Bonne" };
      return {
        student_id: s.id,
        period: selectedPeriod,
        academic_year: ACADEMIC_YEAR,
        absence_heures: Number(d.absence_heures) || 0,
        conduite: d.conduite || "Bonne",
      };
    });

    const { error } = await supabase
      .from("report_cards")
      .upsert(rows, { onConflict: "student_id, period, academic_year" });

    if (error) {
      alert("Erreur lors de l'enregistrement : " + error.message);
      setIsSavingAbsences(false);
      return;
    }

    const { data } = await supabase
      .from("report_cards")
      .select("*")
      .eq("period", selectedPeriod)
      .eq("academic_year", ACADEMIC_YEAR);

    if (data) setReportCards(data);
    setIsSavingAbsences(false);
    alert("Absences et conduite enregistrées !");
  };

  const handleResetStudentAbsence = async (student) => {
    const ok = window.confirm(
      `Effacer l'absence et remettre la conduite à "Bonne" pour ${student.nom} ${student.prenom} ?`
    );
    if (!ok) return;

    setIsSavingAbsences(true);
    const { error } = await supabase
      .from("report_cards")
      .upsert(
        [
          {
            student_id: student.id,
            period: selectedPeriod,
            academic_year: ACADEMIC_YEAR,
            absence_heures: 0,
            conduite: "Bonne",
          },
        ],
        { onConflict: "student_id, period, academic_year" }
      );

    if (error) {
      alert("Erreur : " + error.message);
      setIsSavingAbsences(false);
      return;
    }

    setReportCards((prev) => {
      const exists = prev.some((r) => String(r.student_id) === String(student.id));
      if (exists) {
        return prev.map((r) =>
          String(r.student_id) === String(student.id)
            ? { ...r, absence_heures: 0, conduite: "Bonne" }
            : r
        );
      }
      return [
        ...prev,
        {
          student_id: student.id,
          period: selectedPeriod,
          academic_year: ACADEMIC_YEAR,
          absence_heures: 0,
          conduite: "Bonne",
        },
      ];
    });
    setIsSavingAbsences(false);
  };

  // --- CALCULS ET RANGS ---
  const getClassResults = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const classStudentIds = new Set(classStudents.map((s) => String(s.id)));

    const gradesForClass = allClassGrades.filter(
      (g) =>
        String(g.period || "") === String(selectedPeriod) &&
        (!g.class_name || g.class_name === selectedClass || classStudentIds.has(String(g.student_id)))
    );

    const results = classStudents.map((student) => {
      let totalPoints = 0;
      let totalCoef = 0;

      const studentGrades = gradesForClass.filter(
        (g) => String(g.student_id) === String(student.id)
      );

      const subjectsToUse =
        availableSubjects.length > 0
          ? availableSubjects
          : [...new Set(studentGrades.map((g) => String(g.subject_id)))].map((subjectId) => {
              const info = subjects.find((s) => String(s.id) === subjectId);
              return {
                subject_id: subjectId,
                subjectName: info?.name || "Inconnue",
                categorie: info?.categorie || "Général",
                teacherName: "Non assigné",
                coefficient: 1,
              };
            });

      subjectsToUse.forEach((subj) => {
        const grade = studentGrades.find(
          (g) => String(g.subject_id) === String(subj.subject_id)
        );
        if (!grade) return;

        const vals = [grade.note_1, grade.note_2, grade.note_3]
          .map(parseNote)
          .filter((v) => v !== null);

        if (vals.length > 0) {
          const moyenneMatiere = vals.reduce((a, b) => a + b, 0) / vals.length;
          const coef = Number(subj.coefficient) > 0 ? Number(subj.coefficient) : 1;
          totalPoints += moyenneMatiere * coef;
          totalCoef += coef;
        }
      });

      const moyenneGenerale = totalCoef > 0 ? totalPoints / totalCoef : null;
      return {
        ...student,
        moyenneGenerale: moyenneGenerale !== null ? parseFloat(moyenneGenerale.toFixed(2)) : null,
        totalCoef,
      };
    });

    const sortedResults = [...results].sort((a, b) => {
      if (a.moyenneGenerale === null) return 1;
      if (b.moyenneGenerale === null) return -1;
      return b.moyenneGenerale - a.moyenneGenerale;
    });

    let currentRank = 1;
    for (let i = 0; i < sortedResults.length; i++) {
      if (sortedResults[i].moyenneGenerale !== null) {
        if (i > 0 && sortedResults[i].moyenneGenerale < sortedResults[i - 1].moyenneGenerale) {
          currentRank = i + 1;
        }
        sortedResults[i].rang = currentRank;
      } else {
        sortedResults[i].rang = "-";
      }
    }
    return sortedResults;
  };

  const handleExportResultsCsv = () => {
    if (!selectedClass) return;
    const results = getClassResults();
    const rows = [
      ["Annee", "Periode", "Classe", "Rang", "Matricule", "Nom", "Prenom", "Moyenne"],
      ...results.map((r) => [
        ACADEMIC_YEAR,
        selectedPeriod,
        selectedClass,
        r.rang,
        r.matricule || "",
        r.nom || "",
        r.prenom || "",
        r.moyenneGenerale !== null ? r.moyenneGenerale.toFixed(2) : "",
      ]),
    ];

    const csv = rows
      .map((row) => row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(";"))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeClass = selectedClass.replace(/[^a-zA-Z0-9_-]/g, "_");
    link.href = url;
    link.download = `resultats_${safeClass}_${selectedPeriod}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const buildBulletinData = (student, results) => {
    const studentGrades = allClassGrades.filter((g) => String(g.student_id) === String(student.id));
    const studentResult = results.find((r) => String(r.id) === String(student.id));
    const studentReportCard = reportCards.find((r) => String(r.student_id) === String(student.id)) || {};

    const validMoyennes = results
      .map((r) => r.moyenneGenerale)
      .filter((m) => m !== null && m !== undefined);
    const maxMoy = validMoyennes.length > 0 ? Math.max(...validMoyennes).toFixed(2) : "-";
    const minMoy = validMoyennes.length > 0 ? Math.min(...validMoyennes).toFixed(2) : "-";

    const matieresBulletin = availableSubjects.map((subj) => {
      const grade = studentGrades.find((g) => String(g.subject_id) === String(subj.subject_id));
      let moy = "";
      let moyPond = "";

      if (grade) {
        const vals = [grade.note_1, grade.note_2, grade.note_3]
          .map(parseNote)
          .filter((v) => v !== null);
        if (vals.length > 0) {
          moy = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2);
          moyPond = (parseFloat(moy) * subj.coefficient).toFixed(2);
        }
      }

      let appreciation = "-";
      if (moy !== "") {
        const n = parseFloat(moy);
        if (n >= 16) appreciation = "Très bien";
        else if (n >= 14) appreciation = "Bien";
        else if (n >= 12) appreciation = "Assez bien";
        else if (n >= 10) appreciation = "Passable";
        else if (n >= 8) appreciation = "Insuffisant";
        else appreciation = "Très faible";
      }
      return { ...subj, moy, moyPond, appreciation };
    });

    return {
      student,
      period: selectedPeriod,
      matieresBulletin,
      resultatGeneral: studentResult,
      reportCard: studentReportCard,
      maxMoy,
      minMoy,
    };
  };

  const handleGenerateBulletin = (student) => {
    const results = getClassResults();
    setStudentBulletinData(buildBulletinData(student, results));
  };

  const renderProgrammation = () => (
    <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
      <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
        <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
          <Calendar size={20} /> Programmation des Évaluations ({getPeriodLabel(selectedPeriod)})
        </h2>
      </div>
      {availableSubjects.length === 0 ? (
        <p style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Aucune matière assignée.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
              <th style={{ padding: "12px" }}>Matière</th>
              <th style={{ padding: "12px" }}>Professeur</th>
              <th style={{ padding: "12px" }}>Date Devoir</th>
              <th style={{ padding: "12px" }}>Date Composition</th>
            </tr>
          </thead>
          <tbody>
            {availableSubjects.map((a) => (
              <tr key={a.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: "12px", fontWeight: "600", color: "#2563eb" }}>
                  {a.subjectName} <span style={{ fontSize: "11px", color: "#94a3b8" }}>({a.categorie})</span>
                </td>
                <td style={{ padding: "12px", color: "#64748b" }}>{a.teacherName}</td>
                <td style={{ padding: "12px" }}>
                  <input
                    type="date"
                    defaultValue={getEvalDate(a.subject_id, "Devoir")}
                    onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, "Devoir", e.target.value)}
                    style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                  />
                </td>
                <td style={{ padding: "12px" }}>
                  <input
                    type="date"
                    defaultValue={getEvalDate(a.subject_id, "Composition")}
                    onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, "Composition", e.target.value)}
                    style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  const renderSaisie = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const filledCount = classStudents.filter((s) => {
      const n = notesData[s.id] || {};
      return [n.note_1, n.note_2, n.note_3].some((v) => v !== "" && v !== null && v !== undefined);
    }).length;

    return (
      <>
        <div className="no-print" style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "12px 14px", borderRadius: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#166534", textTransform: "uppercase", marginRight: "4px" }}>
              1. Saisie :
            </span>
            <select
              value={selectedSubject}
              onChange={(e) => {
                if (!confirmLeaveUnsaved()) return;
                setSelectedSubject(e.target.value);
              }}
              style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #86efac", minWidth: "220px", fontWeight: "600", background: "white" }}
            >
              <option value="">Sélectionner une matière...</option>
              {availableSubjects.map((a) => (
                <option key={a.id} value={a.subject_id}>
                  {a.subjectName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSaveNotes}
              disabled={isSaving || !selectedSubject}
              style={{ background: !selectedSubject ? "#94a3b8" : "#16a34a", color: "white", padding: "9px 18px", borderRadius: "8px", border: "none", cursor: !selectedSubject ? "not-allowed" : "pointer", fontWeight: "bold" }}
            >
              {isSaving ? "Enregistrement..." : "Enregistrer"}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!selectedSubject}
              style={{ background: !selectedSubject ? "#94a3b8" : "#2563eb", color: "white", padding: "9px 16px", borderRadius: "8px", border: "none", cursor: !selectedSubject ? "not-allowed" : "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Printer size={16} /> Imprimer cette fiche
            </button>

            {(selectedSubject || hasUnsavedChanges) && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginLeft: "auto", flexWrap: "wrap" }}>
                {selectedSubject && (
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#334155", whiteSpace: "nowrap" }}>
                    {filledCount} / {classStudents.length} saisis
                  </span>
                )}
                {hasUnsavedChanges && (
                  <span style={{ fontSize: "12px", fontWeight: "700", background: "#fef3c7", color: "#92400e", border: "1px solid #f59e0b", padding: "5px 10px", borderRadius: "999px", whiteSpace: "nowrap" }}>
                    Modifications non enregistrées
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", background: "#f8fafc", border: "1px solid #e2e8f0", padding: "10px 14px", borderRadius: "10px" }}>
            <span style={{ fontSize: "12px", fontWeight: "700", color: "#334155", textTransform: "uppercase", marginRight: "4px" }}>
              2. Fiches & Export :
            </span>

            <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer", fontWeight: "600", background: "white", padding: "7px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
              <input
                type="checkbox"
                checked={printBlankSheet}
                onChange={(e) => setPrintBlankSheet(e.target.checked)}
              />
              Fiche vierge (à l'impression)
            </label>

            <button
              type="button"
              onClick={handlePrintAllClassesSheets}
              disabled={classesList.length === 0}
              style={{ background: "#0f172a", color: "white", padding: "9px 16px", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Printer size={16} /> Imprimer toutes les classes
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!selectedClass}
              style={{ background: "#0284c7", color: "white", padding: "9px 16px", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
            >
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>

        <div
          id="grades-print"
          className={`bulletin-print ${printBlankSheet ? "blank-print-sheet" : ""} ${printAllClasses ? "no-print" : ""}`}
          style={{ background: "white", padding: "20px", maxWidth: "900px", margin: "0 auto", color: "black" }}
        >
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <div style={{ fontSize: "10px", display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
              <span>{new Date().toLocaleDateString("fr-FR")} {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
              <span>{getPeriodLabel(selectedPeriod)}</span>
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
            <h2 style={{ fontSize: "16px", margin: "5px 0", textTransform: "uppercase" }}>Fiche de notes</h2>
            <p style={{ fontSize: "14px", fontWeight: "bold", margin: 0 }}>CLASSE : {selectedClass || "-"}</p>
            <p style={{ fontSize: "13px", margin: "5px 0 0 0", fontStyle: "italic" }}>
              Matière / Professeur : {currentSubjectInfo ? `${currentSubjectInfo.subjectName} / ${currentSubjectInfo.teacherName}` : "...................."}
            </p>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "13px" }}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", width: "14%" }}>Matricule</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", width: "38%" }}>Nom & Prénom</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 1</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 2</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 3</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Moyenne</th>
                <th className="no-print" style={{ border: "1px solid #000", padding: "8px", textAlign: "center", width: "10%" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {classStudents.map((s) => {
                const notes = notesData[s.id] || {};
                return (
                  <tr key={s.id}>
                    <td style={{ border: "1px solid #000", padding: "6px", color: "#2563eb", fontWeight: "bold" }}>{s.matricule}</td>
                    <td style={{ border: "1px solid #000", padding: "6px" }}>{s.nom} {s.prenom}</td>
                    <td style={{ border: "1px solid #000", padding: "2px" }}>
                      <input className="print-note-value" disabled={!selectedSubject} type="number" min="0" max="20" step="0.25" value={notes.note_1 ?? ""} onChange={(e) => handleNoteChange(s.id, "note_1", e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                    </td>
                    <td style={{ border: "1px solid #000", padding: "2px" }}>
                      <input className="print-note-value" disabled={!selectedSubject} type="number" min="0" max="20" step="0.25" value={notes.note_2 ?? ""} onChange={(e) => handleNoteChange(s.id, "note_2", e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                    </td>
                    <td style={{ border: "1px solid #000", padding: "2px" }}>
                      <input className="print-note-value" disabled={!selectedSubject} type="number" min="0" max="20" step="0.25" value={notes.note_3 ?? ""} onChange={(e) => handleNoteChange(s.id, "note_3", e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                    </td>
                    <td className="print-note-value" style={{ border: "1px solid #000", padding: "6px", textAlign: "center", fontWeight: "bold" }}>{calculateMoyenne(s.id)}</td>
                    <td className="no-print" style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>
                      <button
                        type="button"
                        disabled={!selectedSubject || isSaving}
                        onClick={() => handleDeleteStudentGrades(s)}
                        style={{
                          background: "#fee2e2",
                          color: "#b91c1c",
                          border: "1px solid #fca5a5",
                          borderRadius: "6px",
                          padding: "4px 8px",
                          fontSize: "12px",
                          fontWeight: "600",
                          cursor: !selectedSubject ? "not-allowed" : "pointer",
                        }}
                      >
                        Effacer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div style={{ marginTop: "40px", textAlign: "right", fontSize: "14px", fontWeight: "bold" }}>
            Signature du professeur : ......................................................
          </div>
        </div>

        {printAllClasses && (
          <div className="print-only" style={{ display: "none" }}>
            {classesList.map((className) => {
              const sheetStudents = students.filter((s) => s.classe === className);
              return (
                <div
                  key={className}
                  className={`bulletin-print sheet-page-break ${printBlankSheet ? "blank-print-sheet" : ""}`}
                  style={{ background: "white", padding: "20px", maxWidth: "900px", margin: "0 auto", color: "black" }}
                >
                  <div style={{ textAlign: "center", marginBottom: "16px" }}>
                    <div style={{ fontSize: "10px", display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                      <span>{new Date().toLocaleDateString("fr-FR")} {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span>{getPeriodLabel(selectedPeriod)}</span>
                    </div>
                    <h1 style={{ fontSize: "18px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
                    <h2 style={{ fontSize: "14px", margin: "4px 0", textTransform: "uppercase" }}>Fiche de notes</h2>
                    <p style={{ fontSize: "13px", fontWeight: "bold", margin: 0 }}>CLASSE : {className}</p>
                    <p style={{ fontSize: "12px", margin: "4px 0 0 0", fontStyle: "italic" }}>
                      Matière / Professeur : ....................
                    </p>
                  </div>

                  <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "12px" }}>
                    <thead>
                      <tr style={{ background: "#f1f5f9" }}>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "left", width: "15%" }}>Matricule</th>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "left", width: "45%" }}>Nom & Prénom</th>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>Note 1</th>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>Note 2</th>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>Note 3</th>
                        <th style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>Moyenne</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sheetStudents.map((s) => (
                        <tr key={s.id}>
                          <td style={{ border: "1px solid #000", padding: "6px", color: "#2563eb", fontWeight: "bold" }}>{s.matricule}</td>
                          <td style={{ border: "1px solid #000", padding: "6px" }}>{s.nom} {s.prenom}</td>
                          <td className="print-note-value" style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}></td>
                          <td className="print-note-value" style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}></td>
                          <td className="print-note-value" style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}></td>
                          <td className="print-note-value" style={{ border: "1px solid #000", padding: "6px", textAlign: "center", fontWeight: "bold" }}></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div style={{ marginTop: "32px", textAlign: "right", fontSize: "13px", fontWeight: "bold" }}>
                    Signature du professeur : ......................................................
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </>
    );
  };

  const renderAbsences = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    return (
      <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #e2e8f0",
            background: "#f8fafc",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
            <ClipboardList size={20} /> Absence & conduite ({getPeriodLabel(selectedPeriod)})
          </h2>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              disabled={isSavingAbsences}
              onClick={handleResetAbsencesDraft}
              style={{
                background: "white",
                color: "#334155",
                border: "1px solid #cbd5e1",
                padding: "8px 14px",
                borderRadius: "8px",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={isSavingAbsences}
              onClick={handleSaveAllAbsences}
              style={{
                background: "#16a34a",
                color: "white",
                border: "none",
                padding: "8px 16px",
                borderRadius: "8px",
                fontWeight: "700",
                cursor: isSavingAbsences ? "not-allowed" : "pointer",
              }}
            >
              {isSavingAbsences ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
              <th style={{ padding: "12px" }}>Nom</th>
              <th style={{ padding: "12px" }}>Absence (h)</th>
              <th style={{ padding: "12px" }}>Conduite</th>
              <th style={{ padding: "12px", textAlign: "center" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {classStudents.map((s) => {
              const d = absencesDraft[s.id] || { absence_heures: 0, conduite: "Bonne" };
              return (
                <tr key={s.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "12px", fontWeight: "600" }}>{s.nom} {s.prenom}</td>
                  <td style={{ padding: "12px" }}>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={d.absence_heures}
                      onChange={(e) => handleAbsenceFieldChange(s.id, "absence_heures", e.target.value)}
                      style={{ width: "85px", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                    />
                  </td>
                  <td style={{ padding: "12px" }}>
                    <select
                      value={d.conduite}
                      onChange={(e) => handleAbsenceFieldChange(s.id, "conduite", e.target.value)}
                      style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                    >
                      <option value="Bonne">Bonne</option>
                      <option value="Passable">Passable</option>
                      <option value="Mauvaise">Mauvaise</option>
                    </select>
                  </td>
                  <td style={{ padding: "12px", textAlign: "center" }}>
                    <button
                      type="button"
                      disabled={isSavingAbsences}
                      onClick={() => handleResetStudentAbsence(s)}
                      style={{
                        background: "#fee2e2",
                        color: "#b91c1c",
                        border: "1px solid #fca5a5",
                        borderRadius: "6px",
                        padding: "5px 10px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                      }}
                    >
                      Effacer
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderResultats = () => {
    const results = getClassResults();
    const validMoyennes = results
      .map((r) => r.moyenneGenerale)
      .filter((m) => m !== null && m !== undefined);

    const moyenneClasse =
      validMoyennes.length > 0
        ? (validMoyennes.reduce((a, b) => a + b, 0) / validMoyennes.length).toFixed(2)
        : "-";
    const maxMoy = validMoyennes.length > 0 ? Math.max(...validMoyennes).toFixed(2) : "-";
    const minMoy = validMoyennes.length > 0 ? Math.min(...validMoyennes).toFixed(2) : "-";
    const admisCount = validMoyennes.filter((m) => m >= 10).length;
    const admisLabel = validMoyennes.length > 0 ? `${admisCount} / ${results.length}` : "-";

    return (
      <div>
        <div
          className="no-print"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "20px",
            alignItems: "center",
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            padding: "12px 14px",
            borderRadius: "10px",
          }}
        >
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!selectedClass || results.length === 0}
            style={{
              background: "#2563eb",
              color: "white",
              padding: "9px 16px",
              borderRadius: "8px",
              border: "none",
              cursor: !selectedClass || results.length === 0 ? "not-allowed" : "pointer",
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Printer size={16} /> Imprimer les résultats
          </button>

          <button
            type="button"
            onClick={handleExportResultsCsv}
            disabled={!selectedClass || results.length === 0}
            style={{
              background: "#0284c7",
              color: "white",
              padding: "9px 16px",
              borderRadius: "8px",
              border: "none",
              cursor: !selectedClass || results.length === 0 ? "not-allowed" : "pointer",
              fontWeight: "bold",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Download size={16} /> Export CSV
          </button>

          <div style={{ marginLeft: "auto", fontSize: "13px", color: "#334155", fontWeight: "600" }}>
            Effectif : {results.length} | Moy. classe : {moyenneClasse} | ≥ 10/20 : {admisLabel}
          </div>
        </div>

        <div
          className="bulletin-print"
          style={{
            background: "white",
            padding: "24px",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            maxWidth: "960px",
            margin: "0 auto",
            color: "#000",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "18px" }}>
            <div style={{ fontSize: "11px", display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
              <span>
                {new Date().toLocaleDateString("fr-FR")}{" "}
                {new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span>Année scolaire : {ACADEMIC_YEAR}</span>
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
            <h2 style={{ fontSize: "15px", margin: "5px 0", textTransform: "uppercase" }}>
              Récapitulatif des résultats — {getPeriodLabel(selectedPeriod)}
            </h2>
            <p style={{ fontSize: "13px", fontWeight: "bold", margin: 0 }}>
              CLASSE : {selectedClass || "-"} | Effectif : {results.length}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "12px",
              border: "1px solid #000",
              padding: "8px 12px",
              marginBottom: "14px",
              fontSize: "12px",
              fontWeight: "600",
            }}
          >
            <span>Moyenne de la classe : {moyenneClasse}</span>
            <span>Plus forte moyenne : {maxMoy}</span>
            <span>Plus faible moyenne : {minMoy}</span>
            <span>Moyenne ≥ 10/20 : {admisLabel}</span>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "13px" }}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", width: "10%" }}>Rang</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", width: "16%" }}>Matricule</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left" }}>Nom & Prénom</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", width: "16%" }}>Moyenne</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", width: "16%" }}>Observation</th>
              </tr>
            </thead>
            <tbody>
              {results.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ border: "1px solid #000", padding: "16px", textAlign: "center", color: "#64748b" }}>
                    Aucun élève trouvé pour cette classe.
                  </td>
                </tr>
              ) : (
                results.map((r) => {
                  const hasMoy = r.moyenneGenerale !== null && r.moyenneGenerale !== undefined;
                  const obs = !hasMoy ? "-" : r.moyenneGenerale >= 10 ? "Passable / Admis" : "Insuffisant";
                  return (
                    <tr key={r.id}>
                      <td style={{ border: "1px solid #000", padding: "7px", textAlign: "center", fontWeight: "bold" }}>
                        {r.rang}
                      </td>
                      <td style={{ border: "1px solid #000", padding: "7px", color: "#2563eb", fontWeight: "600" }}>
                        {r.matricule || "-"}
                      </td>
                      <td style={{ border: "1px solid #000", padding: "7px", fontWeight: "600" }}>
                        {r.nom} {r.prenom}
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          padding: "7px",
                          textAlign: "center",
                          fontWeight: "bold",
                          color: !hasMoy ? "#64748b" : r.moyenneGenerale >= 10 ? "#15803d" : "#b91c1c",
                        }}
                      >
                        {hasMoy ? r.moyenneGenerale.toFixed(2) : "-"}
                      </td>
                      <td style={{ border: "1px solid #000", padding: "7px", textAlign: "center" }}>{obs}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <div style={{ marginTop: "32px", display: "flex", justifyContent: "space-between", fontSize: "13px", fontWeight: "bold" }}>
            <span>Le Secrétariat</span>
            <span>Le Proviseur : ........................................</span>
          </div>
        </div>
      </div>
    );
  };

  const renderBulletinCard = (data, classStudents) => {
    const moyGen = data?.resultatGeneral?.moyenneGenerale ?? 0;
    const totalCoef = data?.resultatGeneral?.totalCoef ?? 0;
    const absenceHeures =
      data?.reportCard?.absence_heures ??
      Number(data?.reportCard?.absences_justifiees || 0) +
        Number(data?.reportCard?.absences_non_justifiees || 0);

    const renderSection = (titre, categorie) => {
      const matieres = data.matieresBulletin.filter((m) => m.categorie === categorie);
      if (matieres.length === 0) return null;

      const totalCoefSec = matieres.reduce((sum, m) => sum + m.coefficient, 0);
      const totalPondSec = matieres.reduce((sum, m) => sum + (parseFloat(m.moyPond) || 0), 0);
      const moyenneSec = totalCoefSec > 0 ? (totalPondSec / totalCoefSec).toFixed(2) : "0.00";

      return (
        <>
          <tr style={{ background: "#e2e8f0", fontWeight: "bold", textAlign: "center", fontSize: "12px" }}>
            <td colSpan="6" style={{ border: "1px solid #000", padding: "4px" }}>{titre}</td>
          </tr>
          {matieres.map((m, idx) => (
            <tr key={idx}>
              <td style={{ border: "1px solid #000", padding: "4px" }}>{m.subjectName}</td>
              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{m.coefficient}</td>
              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{m.moy}</td>
              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{m.moyPond}</td>
              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{m.appreciation}</td>
              <td style={{ border: "1px solid #000", padding: "4px", fontSize: "10px" }}>{m.teacherName}</td>
            </tr>
          ))}
          <tr style={{ fontWeight: "bold" }}>
            <td style={{ border: "1px solid #000", padding: "4px", textAlign: "right" }}>Total {titre.toLowerCase()}</td>
            <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{totalCoefSec}</td>
            <td colSpan="2" style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{totalPondSec.toFixed(2)}</td>
            <td colSpan="2" style={{ border: "1px solid #000", padding: "4px", textAlign: "left" }}>Moyenne: {moyenneSec}</td>
          </tr>
        </>
      );
    };

    return (
      <div
        className="bulletin-print"
        style={{ background: "white", padding: "20px", border: "1px solid #000", maxWidth: "900px", margin: "0 auto", fontFamily: "Arial, sans-serif", fontSize: "12px", color: "#000" }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.7fr 1fr", alignItems: "center", gap: "10px", borderBottom: "1.5px solid #000", paddingBottom: "10px", marginBottom: "10px" }}>
          <div style={{ fontSize: "10px", lineHeight: 1.35, textAlign: "left" }}>
            <div style={{ fontWeight: "bold", fontSize: "13px", textTransform: "uppercase" }}>LYCEE TECHNIQUE BETHEL</div>
            <div>Tel: 25473083 | GSM: 70166697</div>
            <div>
              Adresse: 06 BP 9047 Ouagadougou 06 Tanghuin Secteur 24 coté Ouest de la Mairie de Nongr-Massom derrière la Clinique Notre Dame de la Paix
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
            <img
              src="/logo.jpeg"
              alt="Logo Lycée Technique Bethel"
              style={{ width: "76px", height: "76px", objectFit: "contain" }}
            />
          </div>

          <div style={{ textAlign: "right", fontSize: "11px", fontWeight: "bold" }}>
            Année scolaire: {ACADEMIC_YEAR}
          </div>
        </div>

        <div style={{ textAlign: "center", marginBottom: "10px" }}>
          <h3 style={{ margin: "4px 0", fontSize: "14px", fontWeight: "bold", textTransform: "uppercase", textDecoration: "underline" }}>
            BULLETIN DE NOTES — {getPeriodLabel(data.period).toUpperCase()}
          </h3>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: "16px", border: "1px solid #000", padding: "8px 10px", marginBottom: "10px" }}>
          <div style={{ lineHeight: 1.5, textAlign: "left" }}>
            <div>Classe: <strong>{data.student.classe}</strong></div>
            <div>Nom: <strong>{data.student.nom}</strong></div>
            <div>Prénoms: <strong>{data.student.prenom}</strong></div>
            <div>Matricule: <strong>{data.student.matricule}</strong></div>
          </div>
          <div style={{ lineHeight: 1.5, textAlign: "right" }}>
            <div>Effectif: <strong>{classStudents.length}</strong></div>
            <div>Classe redoublée: <strong>{data.student.redoublant ? "Oui" : "Non"}</strong></div>
            <div>Né le: <strong>{data.student.date_naissance || "..."} à {data.student.lieu_naissance || "..."}</strong></div>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", marginBottom: "10px" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "center", fontSize: "11px" }}>
              <th style={{ border: "1px solid #000", padding: "4px", textAlign: "left" }}>Matières</th>
              <th style={{ border: "1px solid #000", padding: "4px" }}>Coef</th>
              <th style={{ border: "1px solid #000", padding: "4px" }}>Moy</th>
              <th style={{ border: "1px solid #000", padding: "4px" }}>Notes Pondérées</th>
              <th style={{ border: "1px solid #000", padding: "4px" }}>Appréciation</th>
              <th style={{ border: "1px solid #000", padding: "4px" }}>Professeur</th>
            </tr>
          </thead>
          <tbody>
            {renderSection("MATIÈRES SCIENTIFIQUES", "Scientifique")}
            {renderSection("MATIÈRES LITTERAIRES", "Littéraire")}
            {renderSection("MATIÈRES TECHNIQUES", "Technique")}
          </tbody>
        </table>

        <div style={{ display: "flex", border: "1px solid #000" }}>
          <div style={{ flex: 1, padding: "6px", borderRight: "1px solid #000", lineHeight: 1.45 }}>
            <div>TOTAL COEFFICIENT: <strong>{totalCoef}</strong></div>
            <div>TOTAL PONDÉRÉ: <strong>{(moyGen * totalCoef).toFixed(2)}</strong></div>
            <div>MOYENNE SUR 20: <strong>{data.resultatGeneral?.moyenneGenerale ?? "-"}</strong></div>
            <div>RETRAIT DE POINTS: 0</div>
            <div>MOYENNE PÉRIODE: <strong>{data.resultatGeneral?.moyenneGenerale ?? "-"}</strong></div>
          </div>
          <div style={{ flex: 1, padding: "6px", lineHeight: 1.45 }}>
            <div>RANG: <strong>{data.resultatGeneral?.rang} / {classStudents.length}</strong></div>
            <div>MOYENNE ({getPeriodLabel(data.period).toUpperCase()}): <strong>{data.resultatGeneral?.moyenneGenerale ?? "-"}</strong></div>
            <div>MOYENNE LA PLUS ÉLEVÉE: <strong>{data.maxMoy}</strong></div>
            <div>MOYENNE LA PLUS FAIBLE: <strong>{data.minMoy}</strong></div>
            <div>ABSENCES: <strong>{absenceHeures} H</strong></div>
            <div>CONDUITE: <strong>{data.reportCard?.conduite || "Bonne"}</strong></div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "20px", alignItems: "flex-end" }}>
          <div style={{ width: "45%" }}>
            <div style={{ borderBottom: "1px solid #000", marginBottom: "5px", paddingBottom: "2px" }}>APPRÉCIATION DU CONSEIL DES CLASSES</div>
            <div style={{ fontStyle: "italic", fontWeight: "bold", textAlign: "center" }}>
              {moyGen >= 10 ? "PASSABLE" : "TRÈS FAIBLE"}
            </div>
          </div>
          <div style={{ width: "45%", textAlign: "center" }}>
            <div>Ouagadougou le {new Date().toLocaleDateString("fr-FR")}</div>
            <div style={{ marginTop: "20px" }}>Le Proviseur</div>
          </div>
        </div>

        <div
          style={{
            marginTop: "18px",
            paddingTop: "8px",
            borderTop: "1px solid #000",
            textAlign: "center",
            fontSize: "11px",
            fontWeight: "bold",
            letterSpacing: "0.4px",
            textTransform: "uppercase",
          }}
        >
          PAS DE DUPLICATA — CONSERVER L’ORIGINAL.
        </div>
      </div>
    );
  };

  const renderBulletins = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    const results = getClassResults();

    const triggerPrintAllBulletins = () => {
      setShowSignSheet(false);
      setPrintAllBulletins(true);
      setTimeout(() => {
        window.print();
        setPrintAllBulletins(false);
      }, 150);
    };

    const triggerPrintSignSheet = () => {
      setPrintAllBulletins(false);
      setShowSignSheet(true);
      setTimeout(() => {
        window.print();
      }, 150);
    };

    return (
      <div>
        <div className="no-print" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "20px", alignItems: "center" }}>
          <select
            value={studentBulletinData?.student?.id ?? ""}
            onChange={(e) => {
              setShowSignSheet(false);
              const student = classStudents.find((s) => String(s.id) === e.target.value);
              if (student) handleGenerateBulletin(student);
              else setStudentBulletinData(null);
            }}
            style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", minWidth: "220px" }}
          >
            <option value="">Sélectionner un élève pour voir son bulletin...</option>
            {classStudents.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nom} {s.prenom}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => { setShowSignSheet(false); window.print(); }}
            disabled={!studentBulletinData}
            style={{ background: "#2563eb", color: "white", padding: "10px 16px", borderRadius: "8px", border: "none", cursor: studentBulletinData ? "pointer" : "not-allowed", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
          >
            <Printer size={18} /> Imprimer le bulletin
          </button>

          <button
            type="button"
            onClick={triggerPrintAllBulletins}
            disabled={classStudents.length === 0}
            style={{ background: "#0f172a", color: "white", padding: "10px 16px", borderRadius: "8px", border: "none", cursor: classStudents.length > 0 ? "pointer" : "not-allowed", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
          >
            <Printer size={18} /> Imprimer tous les bulletins
          </button>

          <button
            type="button"
            onClick={triggerPrintSignSheet}
            disabled={classStudents.length === 0}
            style={{ background: "#16a34a", color: "white", padding: "10px 16px", borderRadius: "8px", border: "none", cursor: classStudents.length > 0 ? "pointer" : "not-allowed", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}
          >
            <FileText size={18} /> Fiche d'émargement
          </button>
        </div>

        {showSignSheet ? (
          <div className="bulletin-print" style={{ background: "white", padding: "24px", border: "1px solid #000", maxWidth: "960px", margin: "0 auto", color: "#000" }}>
            <div style={{ textAlign: "center", marginBottom: "16px" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: "bold" }}>LYCÉE TECHNIQUE BETHEL</h2>
              <h3 style={{ margin: "6px 0", fontSize: "14px", textTransform: "uppercase" }}>
                Fiche de retrait / émargement des bulletins — {getPeriodLabel(selectedPeriod)}
              </h3>
              <p style={{ margin: 0, fontSize: "13px", fontWeight: "bold" }}>
                CLASSE : {selectedClass} | Effectif : {classStudents.length} | Année : {ACADEMIC_YEAR}
              </p>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "12px" }}>
              <thead>
                <tr style={{ background: "#f1f5f9" }}>
                  <th style={{ border: "1px solid #000", padding: "6px", width: "6%" }}>N°</th>
                  <th style={{ border: "1px solid #000", padding: "6px", width: "14%" }}>Matricule</th>
                  <th style={{ border: "1px solid #000", padding: "6px", textAlign: "left" }}>Nom & Prénom</th>
                  <th style={{ border: "1px solid #000", padding: "6px", width: "10%" }}>Rang</th>
                  <th style={{ border: "1px solid #000", padding: "6px", width: "12%" }}>Moyenne</th>
                  <th style={{ border: "1px solid #000", padding: "6px", width: "26%" }}>Signature / Émargement</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, idx) => (
                  <tr key={r.id}>
                    <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>{idx + 1}</td>
                    <td style={{ border: "1px solid #000", padding: "8px" }}>{r.matricule || "-"}</td>
                    <td style={{ border: "1px solid #000", padding: "8px", fontWeight: "600" }}>{r.nom} {r.prenom}</td>
                    <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>{r.rang}</td>
                    <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>
                      {r.moyenneGenerale !== null ? r.moyenneGenerale.toFixed(2) : "-"}
                    </td>
                    <td style={{ border: "1px solid #000", padding: "8px" }}></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: "24px", display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: "bold" }}>
              <span>Le Secrétariat</span>
              <span>Date de remise : ____ / ____ / 202_</span>
            </div>
          </div>
        ) : studentBulletinData && !printAllBulletins ? (
          renderBulletinCard(studentBulletinData, classStudents)
        ) : !printAllBulletins ? (
          <div className="no-print" style={{ textAlign: "center", padding: "50px", color: "#64748b" }}>
            <FileText size={48} style={{ margin: "0 auto 20px auto", opacity: 0.5 }} />
            <p>Sélectionnez un élève, imprimez tous les bulletins ou ouvrez la fiche d'émargement.</p>
          </div>
        ) : null}

        {printAllBulletins && (
          <div className="print-only">
            {classStudents.map((s) => (
              <div key={s.id} className="sheet-page-break">
                {renderBulletinCard(buildBulletinData(s, results), classStudents)}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <div className="no-print"><Sidebar /></div>
      <div style={{ flex: 1 }}>
        <div className="no-print"><Header title="Module d'Évaluations" /></div>

        <div className="no-print" style={{ background: "white", borderBottom: "1px solid #e2e8f0", padding: "0 30px", display: "flex", gap: "20px", overflowX: "auto" }}>
          <button onClick={() => setActiveTab("programmation")} style={{ padding: "15px 10px", borderBottom: activeTab === "programmation" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "programmation" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><Calendar size={18} /> Programmation</button>
          <button onClick={() => setActiveTab("saisie")} style={{ padding: "15px 10px", borderBottom: activeTab === "saisie" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "saisie" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><BookOpen size={18} /> Saisie (Fiche)</button>
          <button onClick={() => setActiveTab("absences")} style={{ padding: "15px 10px", borderBottom: activeTab === "absences" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "absences" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><ClipboardList size={18} /> Absences</button>
          <button onClick={() => setActiveTab("resultats")} style={{ padding: "15px 10px", borderBottom: activeTab === "resultats" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "resultats" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><BarChart3 size={18} /> Résultats</button>
          <button onClick={() => setActiveTab("bulletins")} style={{ padding: "15px 10px", borderBottom: activeTab === "bulletins" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "bulletins" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><FileText size={18} /> Bulletins</button>
        </div>

        <div style={{ padding: "30px" }} className="print-padding-reset">
          <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
            <select
              value={selectedPeriod}
              onChange={(e) => {
                if (!confirmLeaveUnsaved()) return;
                setSelectedPeriod(e.target.value);
                setSelectedSubject("");
                setStudentBulletinData(null);
                setShowSignSheet(false);
              }}
              style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "bold" }}
            >
              <optgroup label="Trimestres">
                {PERIOD_GROUPS.trimestre.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </optgroup>
              <optgroup label="Semestres">
                {PERIOD_GROUPS.semestre.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </optgroup>
            </select>

            <select
              value={selectedClass}
              onChange={(e) => {
                if (!confirmLeaveUnsaved()) return;
                setSelectedClass(e.target.value);
                setSelectedSubject("");
                setStudentBulletinData(null);
                setShowSignSheet(false);
              }}
              style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "bold" }}
            >
              {classesList.length === 0 ? (
                <option value="">Aucune classe pour ce cycle</option>
              ) : (
                classesList.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))
              )}
            </select>
          </div>

          {loading ? (
            <p style={{ color: "#64748b" }}>Chargement...</p>
          ) : (
            <>
              {activeTab === "programmation" && renderProgrammation()}
              {activeTab === "saisie" && renderSaisie()}
              {activeTab === "absences" && renderAbsences()}
              {activeTab === "resultats" && renderResultats()}
              {activeTab === "bulletins" && renderBulletins()}
            </>
          )}
        </div>
      </div>
      <style>{`@media print { @page { size: A4 portrait; margin: 8mm; } .no-print { display: none !important; } .print-padding-reset { padding: 0 !important; } body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .print-only { display: block !important; } .bulletin-print { border: none !important; padding: 0 !important; box-shadow: none !important; } .blank-print-sheet .print-note-value { color: transparent !important; } .sheet-page-break { page-break-after: always; break-after: page; } .sheet-page-break:last-child { page-break-after: auto; break-after: auto; } }`}</style>
    </div>
  );
}
