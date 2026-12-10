import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, BookOpen, Save, BarChart3, FileText, Calendar, ClipboardList } from "lucide-react";

export default function Grades() {
  const [activeTab, setActiveTab] = useState("programmation");
  
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]); 
  const [teachers, setTeachers] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [allClassGrades, setAllClassGrades] = useState([]);
  const [reportCards, setReportCards] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("S1"); 
  
  const [selectedSubject, setSelectedSubject] = useState("");
  const [notesData, setNotesData] = useState({});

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
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    const fetchEvalsAndGrades = async () => {
      if (!selectedClass || !selectedPeriod) return;
      
      const { data: evalsData } = await supabase.from("evaluations").select("*").eq("class_name", selectedClass).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (evalsData) setEvaluations(evalsData);

      const { data: gradesData } = await supabase.from("grades").select("*").eq("class_name", selectedClass).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (gradesData) setAllClassGrades(gradesData);

      const { data: reportsData } = await supabase.from("report_cards").select("*").eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (reportsData) setReportCards(reportsData);
    };
    fetchEvalsAndGrades();
  }, [selectedClass, selectedPeriod, activeTab]);

  const classesList = [...new Set(students.map((s) => s.classe).filter(Boolean))].sort();

  const availableSubjects = assignments
    .filter(a => a.class_name === selectedClass)
    .map(a => {
      const subjectInfo = subjects.find(s => s.id === a.subject_id);
      const teacherInfo = teachers.find(t => t.id === a.teacher_id);
      return { 
        ...a, 
        subjectName: subjectInfo ? subjectInfo.name : "Inconnue",
        categorie: subjectInfo?.categorie || "Général",
        teacherName: teacherInfo ? `${teacherInfo.nom} ${teacherInfo.prenom}` : "Non assigné",
        coefficient: a.coefficient || 1
      };
    });

  const currentSubjectInfo = availableSubjects.find(s => String(s.subject_id) === String(selectedSubject));

  // --- PROGRAMMATION ---
  const handleSaveEvaluation = async (subjectId, teacherId, type, date) => {
    if (!date) return; 
    const { error } = await supabase.from("evaluations").upsert([{
      class_name: selectedClass, subject_id: subjectId, teacher_id: teacherId,
      period: selectedPeriod, type_evaluation: type, date_evaluation: date, academic_year: ACADEMIC_YEAR
    }], { onConflict: 'class_name, subject_id, period, type_evaluation, academic_year' });

    if (!error) {
      const { data } = await supabase.from("evaluations").select("*").eq("class_name", selectedClass).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
      if (data) setEvaluations(data);
    }
  };

  const getEvalDate = (subjectId, type) => {
    const ev = evaluations.find(e => e.subject_id === subjectId && e.type_evaluation === type && e.class_name === selectedClass);
    return ev ? ev.date_evaluation : "";
  };

  // --- SAISIE DES NOTES ---
  useEffect(() => {
    const fetchExistingGrades = async () => {
      if (!selectedClass || !selectedSubject || !selectedPeriod) { setNotesData({}); return; }
      const data = allClassGrades.filter(g => g.subject_id === selectedSubject);
      const formattedNotes = {};
      data.forEach(g => { formattedNotes[g.student_id] = { note_1: g.note_1, note_2: g.note_2, note_3: g.note_3 }; });
      setNotesData(formattedNotes);
    };
    fetchExistingGrades();
  }, [selectedSubject, allClassGrades]);

  const handleNoteChange = (studentId, field, value) => {
    let numValue = parseFloat(value);
    if (numValue > 20) numValue = 20; if (numValue < 0) numValue = 0;
    setNotesData((prev) => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [field]: isNaN(numValue) ? "" : numValue } }));
  };

  // Calcul de la moyenne sur 3 notes
  const calculateMoyenne = (studentId) => {
    const notes = notesData[studentId] || {};
    const n1 = parseFloat(notes.note_1) || 0;
    const n2 = parseFloat(notes.note_2) || 0;
    const n3 = parseFloat(notes.note_3) || 0;
    
    const hasNotes = notes.note_1 !== "" && notes.note_1 !== undefined || 
                     notes.note_2 !== "" && notes.note_2 !== undefined || 
                     notes.note_3 !== "" && notes.note_3 !== undefined;

    if (!hasNotes) return "";
    
    // Ici on fait la moyenne des 3 notes. Tu peux changer la formule si besoin.
    const moyenne = (n1 + n2 + n3) / 3;
    return moyenne.toFixed(2);
  };

  const handleSaveNotes = async () => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) return alert("Sélectionnez une matière.");
    setIsSaving(true);
    
    const gradesToUpsert = Object.keys(notesData).map(studentId => ({
      student_id: studentId, 
      subject_id: selectedSubject, 
      class_name: selectedClass, 
      period: selectedPeriod, 
      academic_year: ACADEMIC_YEAR,
      note_1: notesData[studentId].note_1 || null, 
      note_2: notesData[studentId].note_2 || null,
      note_3: notesData[studentId].note_3 || null
    })).filter(g => g.note_1 !== null || g.note_2 !== null || g.note_3 !== null);

    if (gradesToUpsert.length === 0) { alert("Aucune note."); setIsSaving(false); return; }
    
    const { error } = await supabase.from("grades").upsert(gradesToUpsert, { onConflict: 'student_id, subject_id, period, academic_year' });
    
    if (error) alert("Erreur : " + error.message); else alert("Notes enregistrées !");
    
    const { data: gradesData } = await supabase.from("grades").select("*").eq("class_name", selectedClass).eq("period", selectedPeriod).eq("academic_year", ACADEMIC_YEAR);
    if (gradesData) setAllClassGrades(gradesData);
    setIsSaving(false);
  };

  // --- ABSENCES & CONDUITE ---
  const handleUpdateReportCard = async (studentId, field, value) => {
    const existing = reportCards.find(r => r.student_id === studentId);
    const payload = { student_id: studentId, period: selectedPeriod, academic_year: ACADEMIC_YEAR, [field]: value };

    if (existing) {
      await supabase.from("report_cards").update(payload).eq("id", existing.id);
      setReportCards(prev => prev.map(r => r.student_id === studentId ? { ...r, [field]: value } : r));
    } else {
      const { data } = await supabase.from("report_cards").insert([payload]).select();
      if (data) setReportCards(prev => [...prev, data[0]]);
    }
  };

  // --- CALCULS ET RANGS ---
  const getClassResults = () => {
    const classStudents = students.filter(s => s.classe === selectedClass);
    const results = classStudents.map(student => {
      let totalPoints = 0, totalCoef = 0;
      availableSubjects.forEach(subj => {
        const studentGrade = allClassGrades.find(g => g.student_id === student.id && g.subject_id === subj.subject_id);
        if (studentGrade) {
          const n1 = parseFloat(studentGrade.note_1) || 0;
          const n2 = parseFloat(studentGrade.note_2) || 0;
          const n3 = parseFloat(studentGrade.note_3) || 0;
          
          let moyenneMatiere = 0;
          let count = 0;
          if (studentGrade.note_1 !== null) { moyenneMatiere += n1; count++; }
          if (studentGrade.note_2 !== null) { moyenneMatiere += n2; count++; }
          if (studentGrade.note_3 !== null) { moyenneMatiere += n3; count++; }
          
          if (count > 0) {
            moyenneMatiere = moyenneMatiere / count;
            totalPoints += (moyenneMatiere * subj.coefficient);
            totalCoef += subj.coefficient;
          }
        }
      });
      const moyenneGenerale = totalCoef > 0 ? (totalPoints / totalCoef) : 0;
      return { ...student, moyenneGenerale: totalCoef > 0 ? parseFloat(moyenneGenerale.toFixed(2)) : null, totalCoef };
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
    const studentReportCard = reportCards.find(r => r.student_id === student.id) || {};

    const matieresBulletin = availableSubjects.map(subj => {
      const grade = studentGrades.find(g => g.subject_id === subj.subject_id);
      let moy = ""; let moyPond = "";
      
      if (grade) {
        const n1 = parseFloat(grade.note_1) || 0;
        const n2 = parseFloat(grade.note_2) || 0;
        const n3 = parseFloat(grade.note_3) || 0;
        let count = 0;
        let sum = 0;
        if (grade.note_1 !== null) { sum += n1; count++; }
        if (grade.note_2 !== null) { sum += n2; count++; }
        if (grade.note_3 !== null) { sum += n3; count++; }
        
        if (count > 0) {
          moy = (sum / count).toFixed(2);
          moyPond = (parseFloat(moy) * subj.coefficient).toFixed(2);
        }
      }

      let appreciation = "-";
      if (moy !== "") {
        if (moy >= 16) appreciation = "Très bien"; else if (moy >= 14) appreciation = "Bien";
        else if (moy >= 12) appreciation = "Assez bien"; else if (moy >= 10) appreciation = "Passable";
        else if (moy >= 8) appreciation = "Insuffisant"; else appreciation = "Très faible";
      }
      return { ...subj, moy, moyPond, appreciation };
    });

    setStudentBulletinData({ student, matieresBulletin, resultatGeneral: studentResult, reportCard: studentReportCard });
  };

  // --- RENDUS ---
  const renderProgrammation = () => (
    // ... (Le code de la programmation reste identique)
    <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
      <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
        <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}><Calendar size={20} /> Programmation des Évaluations</h2>
      </div>
      {availableSubjects.length === 0 ? (
        <p style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Aucune matière assignée.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead><tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}><th style={{ padding: "12px" }}>Matière</th><th style={{ padding: "12px" }}>Professeur</th><th style={{ padding: "12px" }}>Date Devoir</th><th style={{ padding: "12px" }}>Date Composition</th></tr></thead>
          <tbody>
            {availableSubjects.map(a => (
              <tr key={a.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: "12px", fontWeight: "600", color: "#2563eb" }}>{a.subjectName} <span style={{fontSize: "11px", color: "#94a3b8"}}>({a.categorie})</span></td>
                <td style={{ padding: "12px", color: "#64748b" }}>{a.teacherName}</td>
                <td style={{ padding: "12px" }}><input type="date" defaultValue={getEvalDate(a.subject_id, 'Devoir')} onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, 'Devoir', e.target.value)} style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
                <td style={{ padding: "12px" }}><input type="date" defaultValue={getEvalDate(a.subject_id, 'Composition')} onBlur={(e) => handleSaveEvaluation(a.subject_id, a.teacher_id, 'Composition', e.target.value)} style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  // --- LA SAISIE DES NOTES (FIDÈLE A TA PHOTO) ---
  const renderSaisie = () => {
    const classStudents = students.filter((s) => s.classe === selectedClass);
    return (
      <>
        <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
          <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
            <option value="">Sélectionner une matière...</option>
            {availableSubjects.map((a) => <option key={a.id} value={a.subject_id}>{a.subjectName}</option>)}
          </select>
          
          <button onClick={handleSaveNotes} disabled={isSaving || !selectedSubject} style={{ background: "#16a34a", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold" }}>Enregistrer</button>
          
          <button onClick={() => window.print()} style={{ background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}>
            <Printer size={18} /> Imprimer la fiche
          </button>
        </div>
        
        <div id="grades-print" className="bulletin-print" style={{ background: "white", padding: "20px", maxWidth: "900px", margin: "0 auto", color: "black" }}>
          
          {/* En-tête de la fiche (visible à l'écran et à l'impression) */}
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <div style={{ fontSize: "10px", display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
              <span>{new Date().toLocaleDateString("fr-FR")} {new Date().toLocaleTimeString("fr-FR", {hour: '2-digit', minute:'2-digit'})}</span>
              <span>frontend</span>
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
            <h2 style={{ fontSize: "16px", margin: "5px 0", textTransform: "uppercase" }}>Fiche de notes</h2>
            <p style={{ fontSize: "14px", fontWeight: "bold", margin: 0 }}>CLASSE : {selectedClass}</p>
            <p style={{ fontSize: "13px", margin: "5px 0 0 0", fontStyle: "italic" }}>
              Matière / Professeur : {currentSubjectInfo ? `${currentSubjectInfo.subjectName} / ${currentSubjectInfo.teacherName}` : "...................."}
            </p>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "13px" }}>
            <thead>
              <tr style={{ background: "#f1f5f9" }}>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", width: "15%" }}>Matricule</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", width: "45%" }}>Nom & Prénom</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 1</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 2</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Note 3</th>
                <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>Moyenne</th>
              </tr>
            </thead>
            <tbody>
              {classStudents.map(s => {
                const notes = notesData[s.id] || {};
                return (
                <tr key={s.id}>
                  <td style={{ border: "1px solid #000", padding: "6px", color: "#2563eb", fontWeight: "bold" }}>{s.matricule}</td>
                  <td style={{ border: "1px solid #000", padding: "6px" }}>{s.nom} {s.prenom}</td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}><input disabled={!selectedSubject} type="number" max="20" value={notes.note_1 || ""} onChange={(e) => handleNoteChange(s.id, 'note_1', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} /></td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}><input disabled={!selectedSubject} type="number" max="20" value={notes.note_2 || ""} onChange={(e) => handleNoteChange(s.id, 'note_2', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} /></td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}><input disabled={!selectedSubject} type="number" max="20" value={notes.note_3 || ""} onChange={(e) => handleNoteChange(s.id, 'note_3', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} /></td>
                  <td style={{ border: "1px solid #000", padding: "6px", textAlign: "center", fontWeight: "bold" }}>{calculateMoyenne(s.id)}</td>
                </tr>
              )})}
            </tbody>
          </table>

          <div style={{ marginTop: "40px", textAlign: "right", fontSize: "14px", fontWeight: "bold" }}>
            Signature du professeur : ......................................................
          </div>
        </div>
      </>
    );
  };

  // --- ABSENCES ---
  const renderAbsences = () => {
    // ... (identique)
    const classStudents = students.filter((s) => s.classe === selectedClass);
    return (
      <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
          <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}><ClipboardList size={20} /> Absences & Conduite</h2>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead><tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}><th style={{ padding: "12px" }}>Nom</th><th style={{ padding: "12px" }}>Abs. Justifiées</th><th style={{ padding: "12px" }}>Abs. Non Just.</th><th style={{ padding: "12px" }}>Conduite</th></tr></thead>
          <tbody>
            {classStudents.map(s => {
              const rc = reportCards.find(r => r.student_id === s.id) || {};
              return (
                <tr key={s.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: "12px", fontWeight: "600" }}>{s.nom} {s.prenom}</td>
                  <td style={{ padding: "12px" }}><input type="number" defaultValue={rc.absences_justifiees || 0} onBlur={(e) => handleUpdateReportCard(s.id, 'absences_justifiees', parseInt(e.target.value))} style={{ width: "60px", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
                  <td style={{ padding: "12px" }}><input type="number" defaultValue={rc.absences_non_justifiees || 0} onBlur={(e) => handleUpdateReportCard(s.id, 'absences_non_justifiees', parseInt(e.target.value))} style={{ width: "60px", padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }} /></td>
                  <td style={{ padding: "12px" }}>
                    <select defaultValue={rc.conduite || "Bonne"} onChange={(e) => handleUpdateReportCard(s.id, 'conduite', e.target.value)} style={{ padding: "6px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                      <option value="Bonne">Bonne</option>
                      <option value="Passable">Passable</option>
                      <option value="Mauvaise">Mauvaise</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  // --- RESULTATS ---
  const renderResultats = () => {
    // ... (identique)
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

  // --- BULLETINS ---
  const renderBulletins = () => {
    // ... (identique, utilise la même logique de moyenne)
    const classStudents = students.filter(s => s.classe === selectedClass);

    const renderSection = (titre, categorie, data) => {
      const matieres = data.matieresBulletin.filter(m => m.categorie === categorie);
      if (matieres.length === 0) return null;
      
      const totalCoef = matieres.reduce((sum, m) => sum + m.coefficient, 0);
      const totalPond = matieres.reduce((sum, m) => sum + (parseFloat(m.moyPond) || 0), 0);
      const moyenne = totalCoef > 0 ? (totalPond / totalCoef).toFixed(2) : "0.00";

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
            <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{totalCoef}</td>
            <td colSpan="2" style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{totalPond}</td>
            <td colSpan="2" style={{ border: "1px solid #000", padding: "4px", textAlign: "left" }}>Moyenne: {moyenne}</td>
          </tr>
        </>
      );
    };

    return (
      <div>
        <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
          <select onChange={(e) => { const student = classStudents.find(s => s.id === parseInt(e.target.value)); if (student) handleGenerateBulletin(student); }} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", minWidth: "250px" }}>
            <option value="">Sélectionner un élève pour voir son bulletin...</option>
            {classStudents.map(s => <option key={s.id} value={s.id}>{s.nom} {s.prenom}</option>)}
          </select>
          <button onClick={() => window.print()} style={{ background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", cursor: "pointer", fontWeight: "bold", display: "flex", alignItems: "center", gap: "8px" }}>
            <Printer size={18} /> Imprimer le bulletin
          </button>
        </div>

        {studentBulletinData ? (
          <div className="bulletin-print" style={{ background: "white", padding: "20px", border: "1px solid #000", maxWidth: "900px", margin: "0 auto", fontFamily: "Arial, sans-serif", fontSize: "12px" }}>
            <div style={{ textAlign: "center", borderBottom: "1px solid #000", paddingBottom: "10px", marginBottom: "10px" }}>
              <h2 style={{ margin: 0, fontSize: "16px" }}>LYCÉE TECHNIQUE BETHEL</h2>
              <p style={{ margin: "2px 0", fontSize: "10px" }}>Tel: 25473083/GSM:70166697/Adresse:06 BP 9047 Ouagadougou 06 Tanghin Secteur 24</p>
              <h3 style={{ margin: "10px 0 5px 0", fontSize: "14px", textDecoration: "underline" }}>BULLETIN DE NOTES ANNUEL</h3>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
              <div>
                <div>Classe: <strong>{studentBulletinData.student.classe}</strong></div>
                <div>Nom: <strong>{studentBulletinData.student.nom}</strong></div>
                <div>Matricule: <strong>{studentBulletinData.student.matricule}</strong></div>
              </div>
              <div>
                <div>Prénoms: <strong>{studentBulletinData.student.prenom}</strong></div>
                <div>Effectif: <strong>{classStudents.length}</strong></div>
                <div>Né le: <strong>{studentBulletinData.student.date_naissance || "..."} à {studentBulletinData.student.lieu_naissance || "..."}</strong></div>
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
                {renderSection("MATIÈRES SCIENTIFIQUES", "Scientifique", studentBulletinData)}
                {renderSection("MATIÈRES LITTERAIRES", "Littéraire", studentBulletinData)}
                {renderSection("MATIÈRES TECHNIQUES", "Technique", studentBulletinData)}
              </tbody>
            </table>

            <div style={{ display: "flex", border: "1px solid #000" }}>
              <div style={{ flex: 1, padding: "5px", borderRight: "1px solid #000" }}>
                <div>TOTAL COEFFICIENT: <strong>{studentBulletinData.resultatGeneral?.totalCoef}</strong></div>
                <div>TOTAL PONDÉRÉ: <strong>{(studentBulletinData.resultatGeneral?.moyenneGenerale * studentBulletinData.resultatGeneral?.totalCoef || 0).toFixed(2)}</strong></div>
                <div>MOYENNE SUR 20: <strong>{studentBulletinData.resultatGeneral?.moyenneGenerale}</strong></div>
                <div>RETRAIT DE POINTS: 0</div>
                <div>MOYENNE ANNUELLE: <strong>{studentBulletinData.resultatGeneral?.moyenneGenerale}</strong></div>
              </div>
              <div style={{ flex: 1, padding: "5px" }}>
                <div>RANG: <strong>{studentBulletinData.resultatGeneral?.rang} / {classStudents.length}</strong></div>
                <div>MOYENNE DU SEMESTRE: <strong>{studentBulletinData.resultatGeneral?.moyenneGenerale}</strong></div>
                <div>MOYENNE LA PLUS ÉLEVÉE: <strong>...</strong></div>
                <div>MOYENNE LA PLUS FAIBLE: <strong>...</strong></div>
                <div>NOMBRE D'HEURES D'ABSENCE:</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "5px" }}>
                  <span>JUSTIFIÉES: <strong>{studentBulletinData.reportCard?.absences_justifiees || 0} H</strong></span>
                  <span>NON JUSTIFIÉES: <strong>{studentBulletinData.reportCard?.absences_non_justifiees || 0} H</strong></span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "20px", alignItems: "flex-end" }}>
              <div style={{ width: "45%" }}>
                <div style={{ borderBottom: "1px solid #000", marginBottom: "5px", paddingBottom: "2px" }}>APPRÉCIATION DU CONSEIL DES CLASSES</div>
                <div style={{ fontStyle: "italic", fontWeight: "bold", textAlign: "center" }}>
                  {studentBulletinData.resultatGeneral?.moyenneGenerale >= 10 ? "PASSABLE" : "TRÈS FAIBLE"}
                </div>
              </div>
              <div style={{ width: "45%", textAlign: "center" }}>
                <div>Ouagadougou le {new Date().toLocaleDateString("fr-FR")}</div>
                <div style={{ marginTop: "20px" }}>Le Proviseur</div>
              </div>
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
          <button onClick={() => setActiveTab("programmation")} style={{ padding: "15px 10px", borderBottom: activeTab === "programmation" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "programmation" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><Calendar size={18} /> Programmation</button>
          
          <button onClick={() => setActiveTab("saisie")} style={{ padding: "15px 10px", borderBottom: activeTab === "saisie" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "saisie" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><BookOpen size={18} /> Saisie (Fiche)</button>
          
          <button onClick={() => setActiveTab("absences")} style={{ padding: "15px 10px", borderBottom: activeTab === "absences" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "absences" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><ClipboardList size={18} /> Absences</button>
          
          <button onClick={() => setActiveTab("resultats")} style={{ padding: "15px 10px", borderBottom: activeTab === "resultats" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "resultats" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><BarChart3 size={18} /> Résultats</button>
          
          <button onClick={() => setActiveTab("bulletins")} style={{ padding: "15px 10px", borderBottom: activeTab === "bulletins" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "bulletins" ? "#2563eb" : "#64748b", background: "none", border: "none", fontWeight: "600", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "8px" }}><FileText size={18} /> Bulletins</button>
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
          {activeTab === "absences" && renderAbsences()}
          {activeTab === "resultats" && renderResultats()}
          {activeTab === "bulletins" && renderBulletins()}
        </div>
      </div>
      <style>{`@media print { .no-print { display: none !important; } .print-padding-reset { padding: 0 !important; } body { background: white !important; } .print-only { display: block !important; } .bulletin-print { border: none !important; padding: 0 !important; box-shadow: none !important; } }`}</style>
    </div>
  );
}