import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, Filter, BookOpen, Save, CheckCircle, User, BarChart3, Trophy } from "lucide-react";

export default function Grades() {
  const [activeTab, setActiveTab] = useState("saisie"); // "saisie", "resultats", "validation"
  
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]); 
  const [teachers, setTeachers] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  // Sélections globales
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("T1"); // T1, T2, T3, S1, S2
  
  // Sélections pour la saisie
  const [selectedSubject, setSelectedSubject] = useState("");
  
  // Stocke les notes tapées : { "id_eleve": { devoir: 12, compo: 15 } }
  const [notesData, setNotesData] = useState({});
  
  // Stocke TOUTES les notes de la classe pour calculer les rangs
  const [allClassGrades, setAllClassGrades] = useState([]);

  const ACADEMIC_YEAR = "2025-2026"; 

  // --- CHARGEMENT DES DONNÉES DE BASE ---
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      
      const { data: studentsData } = await supabase.from("students").select("*").order("nom", { ascending: true });
      if (studentsData) {
        setStudents(studentsData);
        if (studentsData.length > 0 && studentsData[0].classe) {
          setSelectedClass(studentsData[0].classe);
        }
      }

      const { data: subjectsData } = await supabase.from("matieres").select("*").order("name", { ascending: true });
      if (subjectsData) setSubjects(subjectsData);

      const { data: assignData } = await supabase.from("teacher_assignments").select("*");
      if (assignData) setAssignments(assignData);

      const { data: teachersData } = await supabase.from("enseignants").select("*");
      if (teachersData) setTeachers(teachersData);

      setLoading(false);
    };
    fetchData();
  }, []);

  // --- CHARGEMENT DES NOTES POUR LA SAISIE ---
  useEffect(() => {
    const fetchExistingGrades = async () => {
      if (!selectedClass || !selectedSubject || !selectedPeriod) {
        setNotesData({});
        return;
      }

      const { data, error } = await supabase
        .from("grades")
        .select("*")
        .eq("class_name", selectedClass)
        .eq("subject_id", selectedSubject)
        .eq("period", selectedPeriod)
        .eq("academic_year", ACADEMIC_YEAR);

      if (!error && data) {
        const formattedNotes = {};
        data.forEach(g => {
          formattedNotes[g.student_id] = { devoir: g.devoir_1, compo: g.composition };
        });
        setNotesData(formattedNotes);
      }
    };
    fetchExistingGrades();
  }, [selectedClass, selectedSubject, selectedPeriod]);

  // --- CHARGEMENT DE TOUTES LES NOTES POUR LES STATISTIQUES (Onglet Résultats) ---
  useEffect(() => {
    const fetchAllGrades = async () => {
      if (!selectedClass || !selectedPeriod) return;
      
      const { data, error } = await supabase
        .from("grades")
        .select("*")
        .eq("class_name", selectedClass)
        .eq("period", selectedPeriod)
        .eq("academic_year", ACADEMIC_YEAR);
        
      if (!error && data) setAllClassGrades(data);
    };
    
    if (activeTab === "resultats") {
      fetchAllGrades();
    }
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
        teacherName: teacherInfo ? `${teacherInfo.nom} ${teacherInfo.prenom}` : "Non assigné",
        coefficient: a.coefficient || 1
      };
    });

  const currentSubjectInfo = availableSubjects.find(s => String(s.subject_id) === String(selectedSubject));


  // --- GESTION DES NOTES ---
  const handleNoteChange = (studentId, field, value) => {
    let numValue = parseFloat(value);
    if (numValue > 20) numValue = 20;
    if (numValue < 0) numValue = 0;
    
    setNotesData((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [field]: isNaN(numValue) ? "" : numValue,
      },
    }));
  };

  const calculateMoyenne = (studentId) => {
    const studentNotes = notesData[studentId] || {};
    const devoir = parseFloat(studentNotes.devoir) || 0;
    const compo = parseFloat(studentNotes.compo) || 0;
    const hasNotes = studentNotes.devoir !== "" && studentNotes.devoir !== undefined || studentNotes.compo !== "" && studentNotes.compo !== undefined;
    if (!hasNotes) return "";
    return ((devoir + compo) / 2).toFixed(2);
  };

  // --- SAUVEGARDE DANS SUPABASE ---
  const handleSaveNotes = async () => {
    if (!selectedClass || !selectedSubject || !selectedPeriod) {
      alert("Veuillez sélectionner une période, une classe et une matière.");
      return;
    }

    setIsSaving(true);
    const gradesToUpsert = Object.keys(notesData).map(studentId => ({
      student_id: studentId,
      subject_id: selectedSubject,
      class_name: selectedClass,
      period: selectedPeriod,
      academic_year: ACADEMIC_YEAR,
      devoir_1: notesData[studentId].devoir || null,
      composition: notesData[studentId].compo || null
    })).filter(g => g.devoir_1 !== null || g.composition !== null);

    if (gradesToUpsert.length === 0) {
      alert("Aucune note à enregistrer.");
      setIsSaving(false);
      return;
    }

    const { error } = await supabase.from("grades").upsert(gradesToUpsert, { onConflict: 'student_id, subject_id, period, academic_year' });

    if (error) alert("Erreur : " + error.message);
    else alert("Notes enregistrées !");
    
    setIsSaving(false);
  };

  // --- CALCUL DES RÉSULTATS ET RANGS ---
  const getClassResults = () => {
    const classStudents = students.filter(s => s.classe === selectedClass);
    
    // 1. Calculer la moyenne de chaque élève
    const results = classStudents.map(student => {
      let totalPoints = 0;
      let totalCoef = 0;
      let gradesCount = 0;

      // Pour chaque matière, on cherche la note de l'élève
      availableSubjects.forEach(subj => {
        const studentGrade = allClassGrades.find(g => g.student_id === student.id && g.subject_id === subj.subject_id);
        
        if (studentGrade && (studentGrade.devoir_1 !== null || studentGrade.composition !== null)) {
          const dev = studentGrade.devoir_1 || 0;
          const comp = studentGrade.composition || 0;
          const moyenneMatiere = (dev + comp) / 2;
          
          totalPoints += (moyenneMatiere * subj.coefficient);
          totalCoef += subj.coefficient;
          gradesCount++;
        }
      });

      const moyenneGenerale = totalCoef > 0 ? (totalPoints / totalCoef) : 0;
      
      return {
        ...student,
        moyenneGenerale: totalCoef > 0 ? parseFloat(moyenneGenerale.toFixed(2)) : null,
        totalCoef,
        gradesCount
      };
    });

    // 2. Trier par moyenne décroissante pour le Rang
    const sortedResults = [...results].sort((a, b) => {
      if (a.moyenneGenerale === null) return 1;
      if (b.moyenneGenerale === null) return -1;
      return b.moyenneGenerale - a.moyenneGenerale;
    });

    // 3. Attribuer le rang
    let currentRank = 1;
    for (let i = 0; i < sortedResults.length; i++) {
      if (sortedResults[i].moyenneGenerale !== null) {
        if (i > 0 && sortedResults[i].moyenneGenerale < sortedResults[i-1].moyenneGenerale) {
          currentRank = i + 1;
        }
        sortedResults[i].rang = currentRank;
      } else {
        sortedResults[i].rang = "-";
      }
    }

    return sortedResults;
  };


  const renderClassTable = (className) => {
    const classStudents = students.filter((s) => s.classe === className);
    if (classStudents.length === 0) return null;

    return (
      <div key={className} className="class-sheet" style={{ marginBottom: "40px", pageBreakAfter: "always" }}>
        
        <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "2px solid #000", paddingBottom: "10px" }}>
          <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
          <h2 style={{ fontSize: "16px", margin: "5px 0" }}>FICHE DE NOTES - {selectedPeriod}</h2>
          <p style={{ fontSize: "14px", fontWeight: "bold", margin: 0 }}>CLASSE : {className}</p>
          
          <div style={{ display: "flex", justifyContent: "center", gap: "40px", marginTop: "10px", fontSize: "13px" }}>
            <p style={{ margin: 0 }}>
              Matière : <span style={{ fontWeight: "bold" }}>{currentSubjectInfo?.subjectName || "...................."}</span>
            </p>
            {currentSubjectInfo && (
              <p style={{ margin: 0, display: "flex", alignItems: "center", gap: "5px" }}>
                <User size={14} /> Professeur : <span style={{ fontWeight: "bold" }}>{currentSubjectInfo.teacherName}</span>
              </p>
            )}
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000" }}>
          <thead>
            <tr style={{ background: "#f1f5f9" }}>
              <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", fontSize: "13px" }}>Matricule</th>
              <th style={{ border: "1px solid #000", padding: "8px", textAlign: "left", fontSize: "13px" }}>Nom & Prénom</th>
              <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", fontSize: "13px", width: "100px" }}>Devoir</th>
              <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", fontSize: "13px", width: "100px" }}>Composition</th>
              <th style={{ border: "1px solid #000", padding: "8px", textAlign: "center", fontSize: "13px", width: "100px" }}>Moyenne</th>
            </tr>
          </thead>
          <tbody>
            {classStudents.map((s) => {
              const studentNotes = notesData[s.id] || {};
              return (
                <tr key={s.id}>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", fontSize: "13px", color: "#2563eb", fontWeight: "bold" }}>{s.matricule}</td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", fontSize: "13px", fontWeight: "bold" }}>{s.nom} {s.prenom}</td>
                  
                  <td style={{ border: "1px solid #000", padding: "2px" }}>
                    <input disabled={!selectedSubject} className="no-print-border" type="number" step="0.25" max="20" min="0" value={studentNotes.devoir !== undefined ? studentNotes.devoir : ""} onChange={(e) => handleNoteChange(s.id, 'devoir', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                  </td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}>
                    <input disabled={!selectedSubject} className="no-print-border" type="number" step="0.25" max="20" min="0" value={studentNotes.compo !== undefined ? studentNotes.compo : ""} onChange={(e) => handleNoteChange(s.id, 'compo', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                  </td>
                  <td style={{ border: "1px solid #000", padding: "6px 8px", fontSize: "13px", textAlign: "center", fontWeight: "bold", color: "#16a34a" }}>{calculateMoyenne(s.id)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  // --- RENDU DU TABLEAU DES RÉSULTATS ---
  const renderResultsTable = () => {
    const results = getClassResults();
    
    return (
      <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
        <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
          <h2 style={{ fontSize: "18px", color: "#1e293b", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
            <BarChart3 size={20} /> Résultats - {selectedClass} - {selectedPeriod}
          </h2>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
              <th style={{ padding: "12px" }}>Rang</th>
              <th style={{ padding: "12px" }}>Matricule</th>
              <th style={{ padding: "12px" }}>Nom & Prénom</th>
              <th style={{ padding: "12px", textAlign: "center" }}>Moyenne Générale</th>
              <th style={{ padding: "12px", textAlign: "center" }}>Matières Évaluées</th>
            </tr>
          </thead>
          <tbody>
            {results.length === 0 ? (
              <tr><td colSpan="5" style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Aucune note enregistrée pour cette classe.</td></tr>
            ) : (
              results.map((r, index) => (
                <tr key={r.id} style={{ borderBottom: "1px solid #f1f5f9", background: index === 0 && r.moyenneGenerale !== null ? "#fefce8" : "white" }}>
                  <td style={{ padding: "12px", fontWeight: "bold" }}>
                    {r.rang === 1 && <Trophy size={16} color="#eab308" style={{ marginRight: "5px", verticalAlign: "middle" }} />}
                    {r.rang}
                  </td>
                  <td style={{ padding: "12px", color: "#2563eb" }}>{r.matricule}</td>
                  <td style={{ padding: "12px", fontWeight: "bold" }}>{r.nom} {r.prenom}</td>
                  <td style={{ padding: "12px", textAlign: "center", fontWeight: "bold", color: r.moyenneGenerale >= 10 ? "#16a34a" : "#dc2626" }}>
                    {r.moyenneGenerale !== null ? r.moyenneGenerale.toFixed(2) : "-"}
                  </td>
                  <td style={{ padding: "12px", textAlign: "center", color: "#64748b" }}>
                    {r.gradesCount} / {availableSubjects.length}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <div className="no-print"><Sidebar /></div>

      <div style={{ flex: 1 }}>
        <div className="no-print"><Header title="Gestion des Notes & Résultats" /></div>

        {/* --- BARRE D'ONGLETS PRO --- */}
        <div className="no-print" style={{ background: "white", borderBottom: "1px solid #e2e8f0", padding: "0 30px", display: "flex", gap: "20px" }}>
          <button onClick={() => setActiveTab("saisie")} style={{ padding: "15px 10px", background: "none", border: "none", borderBottom: activeTab === "saisie" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "saisie" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            <BookOpen size={18} /> Saisie des Notes
          </button>
          <button onClick={() => setActiveTab("resultats")} style={{ padding: "15px 10px", background: "none", border: "none", borderBottom: activeTab === "resultats" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "resultats" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            <BarChart3 size={18} /> Résultats & Rangs
          </button>
          <button onClick={() => setActiveTab("validation")} style={{ padding: "15px 10px", background: "none", border: "none", borderBottom: activeTab === "validation" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "validation" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle size={18} /> Validation
          </button>
        </div>

        <div style={{ padding: "30px" }} className="print-padding-reset">
          
          {/* SÉLECTEUR DE PÉRIODE (Toujours visible) */}
          <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "#eff6ff", padding: "8px 12px", borderRadius: "8px", border: "1px solid #bfdbfe" }}>
              <span style={{ fontWeight: "bold", color: "#1e40af", fontSize: "14px" }}>Période :</span>
              <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "bold", color: "#1e40af" }}>
                <optgroup label="Trimestres (Général)">
                  <option value="T1">1er Trimestre</option>
                  <option value="T2">2ème Trimestre</option>
                  <option value="T3">3ème Trimestre</option>
                </optgroup>
                <optgroup label="Semestres (Technique)">
                  <option value="S1">1er Semestre</option>
                  <option value="S2">2ème Semestre</option>
                </optgroup>
              </select>
            </div>
            
            <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "white", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
              <Filter size={16} color="#64748b" />
              <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSubject(""); }} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "600", color: "#334155", minWidth: "150px" }}>
                {classesList.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {/* --- ONGLET SAISIE --- */}
          {activeTab === "saisie" && (
            <>
              <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
                <div style={{ display: "flex", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "white", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                    <BookOpen size={16} color="#64748b" />
                    <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "600", color: "#334155", minWidth: "200px" }}>
                      <option value="">Sélectionner une matière...</option>
                      {availableSubjects.map((a) => <option key={a.id} value={a.subject_id}>{a.subjectName}</option>)}
                    </select>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button onClick={handleSaveNotes} disabled={isSaving || !selectedSubject} style={{ display: "flex", alignItems: "center", gap: "8px", background: (isSaving || !selectedSubject) ? "#94a3b8" : "#16a34a", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: (isSaving || !selectedSubject) ? "not-allowed" : "pointer" }}>
                    <Save size={18} /> {isSaving ? "Enregistrement..." : "Enregistrer"}
                  </button>
                  <button onClick={() => window.print()} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <Printer size={18} /> Imprimer
                  </button>
                </div>
              </div>

              <div id="grades-print">
                {loading ? <p style={{ textAlign: "center" }}>Chargement...</p> : selectedClass ? renderClassTable(selectedClass) : <p>Veuillez sélectionner une classe.</p>}
              </div>
            </>
          )}

          {/* --- ONGLET RÉSULTATS --- */}
          {activeTab === "resultats" && (
            <div className="no-print">
              {renderResultsTable()}
            </div>
          )}

          {/* --- ONGLET VALIDATION (Placeholder) --- */}
          {activeTab === "validation" && (
            <div className="no-print" style={{ background: "white", padding: "40px", borderRadius: "12px", textAlign: "center", color: "#64748b" }}>
              <CheckCircle size={48} style={{ margin: "0 auto 20px auto", color: "#cbd5e1" }} />
              <h2 style={{ fontSize: "18px", color: "#1e293b", marginBottom: "10px" }}>Validation des notes</h2>
              <p>Cette section permettra de verrouiller les notes une fois qu'elles sont saisies et que le conseil de classe est passé.</p>
            </div>
          )}

        </div>
      </div>

      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-padding-reset { padding: 0 !important; }
          body { background: white !important; }
          #grades-print { border: none !important; padding: 0 !important; }
          .class-sheet { page-break-after: always; }
          .class-sheet:last-child { page-break-after: auto; }
          .no-print-border { border: none !important; outline: none !important; background: transparent !important; }
          input[type=number]::-webkit-inner-spin-button, input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        }
      `}</style>
    </div>
  );
}