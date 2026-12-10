import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, Filter, BookOpen, Save, BarChart3, Trophy, FileText, Calendar, User } from "lucide-react";

export default function Grades() {
  const [activeTab, setActiveTab] = useState("programmation"); // programmation, saisie, resultats, bulletins
  
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]); 
  const [teachers, setTeachers] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [allClassGrades, setAllClassGrades] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("T1"); 
  
  // Pour la saisie
  const [selectedSubject, setSelectedSubject] = useState("");
  const [activeEvalType, setActiveEvalType] = useState("Devoir"); // Devoir ou Composition
  const [notesData, setNotesData] = useState({});

  // Pour les bulletins
  const [selectedStudentForBulletin, setSelectedStudentForBulletin] = useState(null);
  const [studentBulletinData, setStudentBulletinData] = useState(null);

  const ACADEMIC_YEAR = "2025-2026"; 

  const fetchData = async () => {
    setLoading(true);
    const { data: studentsData } = await supabase.from("students").select("*").order("nom", { ascending: true });
    if (studentsData) {
      setStudents(studentsData);
      if (studentsData.length > 0 && studentsData[0].classe) setSelectedClass(studentsData[0].classe);
    }
    const { data: subjectsData } = await supabase.from("matieres").select("*").order("name", { ascending: true });
    if (subjectsData) setSubjects(subjectsData);
    const { data: assignData } = await supabase.from("teacher_assignments").select("*");
    if (assignData) setAssignments(assignData);
    const { data: teachersData } = await supabase.from("enseignants").select("*");
    if (teachersData) setTeachers(teachersData);
    const { data: evalsData } = await supabase.from("evaluations").select("*").eq("academic_year", ACADEMIC_YEAR).eq("period", selectedPeriod);
    if (evalsData) setEvaluations(evalsData);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [selectedPeriod, selectedClass]);

  const classesList = [...new Set(students.map((s) => s.classe).filter(Boolean))].sort();

  const availableSubjects = assignments
    .filter(a => a.class_name === selectedClass)
    .map(a => {
      const subjectInfo = subjects.find(s => s.id === a.subject_id);
      const teacherInfo = teachers.find(t => t.id === a.teacher_id);
      return { 
        ...a, 
        subjectName: subjectInfo ? subjectInfo.name : "Inconnue",
        teacherName: teacherInfo ? `${teacherInfo.nom} ${teacherInfo.prenom}` : "Non assigné",
        coefficient: a.coefficient || 1
      };
    });

  const currentSubjectInfo = availableSubjects.find(s => String(s.subject_id) === String(selectedSubject));

  // --- LOGIQUE DE PROGRAMMATION ---
  const handleSaveEvaluation = async (subjectId, teacherId, type, date) => {
    if (!date) return; 
    const { error } = await supabase.from("evaluations").upsert([{
      class_name: selectedClass, subject_id: subjectId, teacher_id: teacherId,
      period: selectedPeriod, type_evaluation: type, date_evaluation: date, academic_year: ACADEMIC_YEAR
    }], { onConflict: 'class_name, subject_id, period, type_evaluation, academic_year' });

    if (!error) {
      const { data } = await supabase.from("evaluations").select("*").eq("academic_year", ACADEMIC_YEAR).eq("period", selectedPeriod);
      if (data) setEvaluations(data);
    }
  };

  const getEvalDate = (subjectId, type) => {
    const ev = evaluations.find(e => e.subject_id === subjectId && e.type_evaluation === type && e.class_name === selectedClass);
    return ev ? ev.date_evaluation : "";
  };

  // --- LOGIQUE DE SAISIE ---
  useEffect(() => {
    const fetchExistingGrades = async () => {
      if (!selectedClass || !selectedSubject || !selectedPeriod) { setNotesData({}); return; }
      const { data } = await supabase.from("grades").select("*").eq("class_name", selectedClass).eq("subject_id", selectedSubject).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (data) {
        const formattedNotes = {};
        data.forEach(g => { formattedNotes[g.student_id] = { devoir: g.devoir_1, compo: g.composition }; });
        setNotesData(formattedNotes);
      }
    };
    fetchExistingGrades();
  }, [selectedClass, selectedSubject, selectedPeriod]);

  const handleNoteChange = (studentId, field, value) => {
    let numValue = parseFloat(value);
    if (numValue > 20) numValue = 20; if (numValue < 0) numValue = 0;
    setNotesData((prev) => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [field]: isNaN(numValue) ? "" : numValue } }));
  };

  const handleSaveNotes = async () => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) return alert("Sélectionnez une période, classe et matière.");
    setIsSaving(true);
    const gradesToUpsert = Object.keys(notesData).map(studentId => ({
      student_id: studentId, subject_id: selectedSubject, class_name: selectedClass, period: selectedPeriod, academic_year: ACADEMIC_YEAR,
      devoir_1: notesData[studentId].devoir || null, composition: notesData[studentId].compo || null
    })).filter(g => g.devoir_1 !== null || g.composition !== null);

    if (gradesToUpsert.length === 0) { alert("Aucune note."); setIsSaving(false); return; }
    const { error } = await supabase.from("grades").upsert(gradesToUpsert, { onConflict: 'student_id, subject_id, period, academic_year' });
    if (error) alert("Erreur : " + error.message); else alert("Notes enregistrées !");
    setIsSaving(false);
  };

  // --- CALCUL DES RÉSULTATS ET RANGS ---
  useEffect(() => {
    const fetchAllGrades = async () => {
      if (!selectedClass || !selectedPeriod) return;
      const { data } = await supabase.from("grades").select("*").eq("class_name", selectedClass).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (data) setAllClassGrades(data);
    };
    if (activeTab === "resultats" || activeTab === "bulletins") fetchAllGrades();
  }, [selectedClass, selectedPeriod, activeTab]);

  const getClassResults = () => {
    const classStudents = students.filter(s => s.classe === selectedClass);
    const results = classStudents.map(student => {
      let totalPoints = 0, totalCoef = 0, gradesCount = 0;
      availableSubjects.forEach(subj => {
        const studentGrade = allClassGrades.find(g => g.student_id === student.id && g.subject_id === subj.subject_id);
        if (studentGrade && (studentGrade.devoir_1 !== null || studentGrade.composition !== null)) {
          const moyenneMatiere = ((studentGrade.devoir_1 || 0) + (studentGrade.composition || 0)) / 2;
          totalPoints += (moyenneMatiere * subj.coefficient);
          totalCoef += subj.coefficient;
          gradesCount++;
        }
      });
      const moyenneGenerale = totalCoef > 0 ? (totalPoints / totalCoef) : 0;
      return { ...student, moyenneGenerale: totalCoef > 0 ? parseFloat(moyenneGenerale.toFixed(2)) : null, totalCoef, gradesCount };
    });

    const sortedResults = [...results].sort((a, b) => {
      if (a.moyenneGenerale === null) return 1; if (b.moyenneGenerale === null) return -1; return b.moyenneGenerale - a.moyenneGenerale;
    });
    let currentRank = 1;
    for (let i = 0; i < sortedResults.length; i++) {
      if (sortedResults[i].moyenneGenerale !== null) {
        if (i > 0 && sortedResults[i].moyenneGenerale < sortedResults[i-1].moyenneGenerale) currentRank = i + 1;
        sortedResults[i].rang = currentRank;
      } else sortedResults[i].rang = "-";
    }
    return sortedResults;
  };

  const handleGenerateBulletin = (student) => {
    const studentGrades = allClassGrades.filter(g => g.student_id === student.id);
    const results = getClassResults();
    const studentResult = results.find(r => r.id === student.id);

    const matieresBulletin = availableSubjects.map(subj => {
      const grade = studentGrades.find(g => g.subject_id === subj.subject_id);
      const dev = grade?.devoir_1 !== null && grade?.devoir_1 !== undefined ? grade.devoir_1 : "";
      const comp = grade?.composition !== null && grade?.composition !== undefined ? grade.composition : "";
      let moy = ""; let moyPond = "";
      if (dev !== "" || comp !== "") {
        moy = (((parseFloat(dev) || 0) + (parseFloat(comp) || 0)) / 2).toFixed(2);
        moyPond = (parseFloat(moy) * subj.coefficient).toFixed(2);
      }
      let appreciation = "-";
      if (moy !== "") {
        if (moy >= 16) appreciation = "Très bien"; else if (moy >= 14) appreciation = "Bien";
        else if (moy >= 12) appreciation = "Assez bien"; else if (moy >= 10) appreciation = "Passable";
        else if (moy >= 8) appreciation = "Insuffisant"; else appreciation = "Très faible";
      }
      return { ...subj, dev, comp, moy, moyPond, appreciation };
    });
    setStudentBulletinData({ student, matieresBulletin, resultatGeneral: studentResult });
  };

  // --- RENDUS ---
  const renderProgrammation = () => (
    <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
      <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
        <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}><Calendar size={20} /> Programmation des Évaluations</h2>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
        <thead><tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}><th style={{ padding: "12px" }}>Matière</th><th style={{ padding: "12px" }}>Professeur</th><th style={{ padding: "12px" }}>Date Devoir</th><th style={{ padding: "12px" }}>Date Composition</th></tr></thead>
        <tbody>
          {availableSubjects.map(a => (
            <tr key={a.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
              <td style={{ padding: "12px", fontWeight: "600", color: "#2563eb" }}>{a.subjectName}</td>
              <td style={{ padding: "12px", color: "#64748b" }}>{a.teacherName}</td>
              <td style={{ padding: "12px" }}><input type="date" defaultValue={getEvalDate(a.subject_id, 'Devoir')} onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, 'Devoir', e.target.value)} style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
              <td style={{ padding: "12px" }}><input type="date" defaultValue={getEvalDate(a.subject_id, 'Composition')} onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, 'Composition', e.target.value)} style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const renderSaisie = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    return (
      <>
        <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
          <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
            <option value="">Sélectionner une matière...</option>
            {availableSubjects.map((a) => <option key={a.id} value={a.subject_id}>{a.subjectName}</option>)}
          </select>
          <button onClick={handleSaveNotes} disabled={isSaving || !selectedSubject} style={{ background: "#16a34a", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", cursor: "pointer" }}>Enregistrer</button>
        </div>
        <div id="grades-print">
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <h1>LYCÉE TECHNIQUE BETHEL</h1>
            <h2>FICHE DE NOTES - {selectedPeriod}</h2>
            <p>CLASSE : {selectedClass} | Matière : {currentSubjectInfo?.subjectName || "..."} | Prof : {currentSubjectInfo?.teacherName || "..."}</p>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000" }}>
            <thead><tr style={{ background: "#f1f5f9" }}><th style={{ border: "1px solid #000", padding: "8px" }}>Matricule</th><th style={{ border: "1px solid #000", padding: "8px" }}>Nom</th><th style={{ border: "1px solid #000", padding: "8px" }}>Devoir</th><th style={{ border: "1px solid #000", padding: "8px" }}>Compo</th><th style={{ border: "1px solid #000", padding: "8px" }}>Moy</th></tr></thead>
            <tbody>
              {classStudents.map(s => (
                <tr key={s.id}>
                  <td style={{ border: "1px solid #000", padding: "6px" }}>{s.matricule}</td>
                  <td style={{ border: "1px solid #000", padding: "6px" }}>{s.nom} {s.prenom}</td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}><input disabled={!selectedSubject} type="number" max="20" value={notesData[s.id]?.devoir || ""} onChange={(e) => handleNoteChange(s.id, 'devoir', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center" }} /></td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}><input disabled={!selectedSubject} type="number" max="20" value={notesData[s.id]?.compo || ""} onChange={(e) => handleNoteChange(s.id, 'compo', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center" }} /></td>
                  <td style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>{calculateMoyenne(s.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderResultats = () => {
    const results = getClassResults();
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", background: "white" }}>
        <thead><tr style={{ background: "#f1f5f9" }}><th style={{ padding: "10px" }}>Rang</th><th style={{ padding: "10px" }}>Nom</th><th style={{ padding: "10px" }}>Moyenne</th></tr></thead>
        <tbody>
          {results.map(r => (<tr key={r.id} style={{ borderBottom: "1px solid #e2e8f0" }}><td style={{ padding: "10px" }}>{r.rang}</td><td style={{ padding: "10px" }}>{r.nom} {r.prenom}</td><td style={{ padding: "10px", fontWeight: "bold", color: r.moyenneGenerale >= 10 ? "green" : "red" }}>{r.moyenneGenerale !== null ? r.moyenneGenerale.toFixed(2) : "-"}</td></tr>))}
        </tbody>
      </table>
    );
  };

  const renderBulletins = () => {
    const classStudents = students.filter(s => s.classe === selectedClass);
    return (
      <div>
        <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
          <select onChange={(e) => { const student = classStudents.find(s => s.id === parseInt(e.target.value)); if (student) handleGenerateBulletin(student); }} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", minWidth: "250px" }}>
            <option value="">Sélectionner un élève pour voir son bulletin...</option>
            {classStudents.map(s => <option key={s.id} value={s.id}>{s.nom} {s.prenom}</option>)}
          </select>
          <button onClick={() => window.print()} style={{ background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", cursor: "pointer" }}>Imprimer le bulletin</button>
        </div>
        {studentBulletinData ? (
          <div className="bulletin-print" style={{ background: "white", padding: "40px", borderRadius: "8px", border: "1px solid #000", maxWidth: "900px", margin: "0 auto", fontFamily: "serif" }}>
            <div style={{ textAlign: "center", borderBottom: "2px solid #000", paddingBottom: "15px", marginBottom: "20px" }}>
              <h1 style={{ margin: 0, fontSize: "24px", textTransform: "uppercase" }}>LYCÉE TECHNIQUE BETHEL</h1>
              <p style={{ margin: "5px 0", fontSize: "14px" }}>BULLETIN DE NOTES - {selectedPeriod}</p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "20px", fontSize: "14px" }}>
              <div><strong>Nom :</strong> {studentBulletinData.student.nom}</div><div><strong>Prénoms :</strong> {studentBulletinData.student.prenom}</div>
              <div><strong>Classe :</strong> {studentBulletinData.student.classe}</div><div><strong>Matricule :</strong> {studentBulletinData.student.matricule}</div>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "13px" }}>
              <thead><tr style={{ background: "#e5e7eb", textAlign: "center" }}><th style={{ border: "1px solid #000", padding: "8px", textAlign: "left" }}>Matières</th><th style={{ border: "1px solid #000", padding: "8px" }}>Coef</th><th style={{ border: "1px solid #000", padding: "8px" }}>Devoir</th><th style={{ border: "1px solid #000", padding: "8px" }}>Compo</th><th style={{ border: "1px solid #000", padding: "8px" }}>Moy</th><th style={{ border: "1px solid #000", padding: "8px" }}>Appréciation</th></tr></thead>
              <tbody>
                {studentBulletinData.matieresBulletin.map((m, idx) => (
                  <tr key={idx}><td style={{ border: "1px solid #000", padding: "6px" }}>{m.subjectName}</td><td style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>{m.coefficient}</td><td style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>{m.dev}</td><td style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>{m.comp}</td><td style={{ border: "1px solid #000", padding: "6px", textAlign: "center", fontWeight: "bold" }}>{m.moy}</td><td style={{ border: "1px solid #000", padding: "6px", textAlign: "center" }}>{m.appreciation}</td></tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: "flex", justifyContent: "space-between", border: "1px solid #000", padding: "10px", fontSize: "14px", fontWeight: "bold", marginTop: "10px" }}>
              <div>Moyenne Générale : <span style={{ fontSize: "16px", color: "#2563eb" }}>{studentBulletinData.resultatGeneral?.moyenneGenerale?.toFixed(2) || "-"} / 20</span></div>
              <div>Rang : {studentBulletinData.resultatGeneral?.rang || "-"}</div>
            </div>
          </div>
        ) : (<div className="no-print" style={{ textAlign: "center", padding: "50px", color: "#64748b" }}><FileText size={48} style={{ margin: "0 auto 20px auto", opacity: 0.5 }} /><p>Sélectionnez un élève pour générer son bulletin.</p></div>)}
      </div>
    );
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <div className="no-print"><Sidebar /></div>
      <div style={{ flex: 1 }}>
        <div className="no-print"><Header title="Module d'Évaluations" /></div>

        <div className="no-print" style={{ background: "white", borderBottom: "1px solid #e2e8f0", padding: "0 30px", display: "flex", gap: "20px", overflowX: "auto" }}>
          <button onClick={() => setActiveTab("programmation")} style={{ padding: "15px 10px", borderBottom: activeTab === "programmation" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "programmation" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}><Calendar size={18} /> Programmation</button>
          <button onClick={() => setActiveTab("saisie")} style={{ padding: "15px 10px", borderBottom: activeTab === "saisie" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "saisie" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}><BookOpen size={18} /> Saisie des Notes</button>
          <button onClick={() => setActiveTab("resultats")} style={{ padding: "15px 10px", borderBottom: activeTab === "resultats" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "resultats" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}><BarChart3 size={18} /> Résultats & Rangs</button>
          <button onClick={() => setActiveTab("bulletins")} style={{ padding: "15px 10px", borderBottom: activeTab === "bulletins" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "bulletins" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}><FileText size={18} /> Bulletins</button>
        </div>

        <div style={{ padding: "30px" }} className="print-padding-reset">
          <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
            <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "bold" }}>
              <optgroup label="Trimestres"><option value="T1">1er Trimestre</option><option value="T2">2ème Trimestre</option><option value="T3">3ème Trimestre</option></optgroup>
              <optgroup label="Semestres"><option value="S1">1er Semestre</option><option value="S2">2ème Semestre</option></optgroup>
            </select>
            <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSubject(""); setStudentBulletinData(null); }} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontWeight: "bold" }}>
              {classesList.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          {activeTab === "programmation" && renderProgrammation()}
          {activeTab === "saisie" && renderSaisie()}
          {activeTab === "resultats" && renderResultats()}
          {activeTab === "bulletins" && renderBulletins()}
        </div>
      </div>
      <style>{`@media print { .no-print { display: none !important; } .print-padding-reset { padding: 0 !important; } body { background: white !important; } .bulletin-print { border: none !important; padding: 0 !important; box-shadow: none !important; } }`}</style>
    </div>
  );
}