import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, Filter, BookOpen, Save, CheckCircle, User } from "lucide-react";

export default function Grades() {
  const [activeTab, setActiveTab] = useState("saisie");
  
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]); 
  const [teachers, setTeachers] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  
  // Stocke les notes tapées : { "id_eleve": { devoir: 12, compo: 15 } }
  const [notesData, setNotesData] = useState({});

  // Période scolaire (à adapter selon ton année)
  const ACADEMIC_YEAR = "2025-2026";
  const CURRENT_PERIOD = "T1"; // À rendre dynamique plus tard (T1, T2, S1, etc.)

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

  // --- CHARGEMENT DES NOTES EXISTANTES QUAND CLASSE/MATIÈRE CHANGE ---
  useEffect(() => {
    const fetchExistingGrades = async () => {
      if (!selectedClass || !selectedSubject) {
        setNotesData({});
        return;
      }

      const { data, error } = await supabase
        .from("grades")
        .select("*")
        .eq("class_name", selectedClass)
        .eq("subject_id", selectedSubject)
        .eq("period", CURRENT_PERIOD)
        .eq("academic_year", ACADEMIC_YEAR);

      if (!error && data) {
        const formattedNotes = {};
        data.forEach(g => {
          formattedNotes[g.student_id] = {
            devoir: g.devoir_1,
            compo: g.composition
          };
        });
        setNotesData(formattedNotes);
      }
    };

    fetchExistingGrades();
  }, [selectedClass, selectedSubject]);


  const classesList = [...new Set(students.map((s) => s.classe).filter(Boolean))].sort();

  const availableSubjects = assignments
    .filter(a => a.class_name === selectedClass)
    .map(a => {
      const subjectInfo = subjects.find(s => s.id === a.subject_id);
      const teacherInfo = teachers.find(t => t.id === a.teacher_id);
      return { 
        ...a, 
        subjectName: subjectInfo ? subjectInfo.name : "Inconnue",
        teacherName: teacherInfo ? `${teacherInfo.nom} ${teacherInfo.prenom}` : "Non assigné"
      };
    });

  // Infos de la matière sélectionnée (pour afficher le prof)
  const currentSubjectInfo = availableSubjects.find(s => String(s.subject_id) === String(selectedSubject));


  // --- GESTION DES NOTES ---
  const handleNoteChange = (studentId, field, value) => {
    let numValue = parseFloat(value);
    
    // Sécurité : on bloque au-dessus de 20 et en dessous de 0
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

    const hasNotes = studentNotes.devoir !== "" && studentNotes.devoir !== undefined || 
                     studentNotes.compo !== "" && studentNotes.compo !== undefined;

    if (!hasNotes) return "";
    
    const moyenne = (devoir + compo) / 2;
    return moyenne.toFixed(2);
  };

  // --- SAUVEGARDE DANS SUPABASE ---
  const handleSaveNotes = async () => {
    if (!selectedClass || !selectedSubject) {
      alert("Veuillez sélectionner une classe et une matière.");
      return;
    }

    setIsSaving(true);
    
    // On prépare un tableau avec toutes les notes à insérer/mettre à jour
    const gradesToUpsert = Object.keys(notesData).map(studentId => ({
      student_id: studentId,
      subject_id: selectedSubject,
      class_name: selectedClass,
      period: CURRENT_PERIOD,
      academic_year: ACADEMIC_YEAR,
      devoir_1: notesData[studentId].devoir || null,
      composition: notesData[studentId].compo || null
    })).filter(g => g.devoir_1 !== null || g.composition !== null); // On ne sauvegarde que ceux qui ont des notes

    if (gradesToUpsert.length === 0) {
      alert("Aucune note à enregistrer.");
      setIsSaving(false);
      return;
    }

    // Utilisation de "upsert" pour mettre à jour si la note existe déjà, ou l'insérer sinon
    const { error } = await supabase
      .from("grades")
      .upsert(gradesToUpsert, { 
        onConflict: 'student_id, subject_id, period, academic_year' 
      });

    if (error) {
      alert("Erreur lors de l'enregistrement : " + error.message);
    } else {
      alert("Notes enregistrées avec succès !");
    }
    
    setIsSaving(false);
  };


  const renderClassTable = (className) => {
    const classStudents = students.filter((s) => s.classe === className);
    if (classStudents.length === 0) return null;

    return (
      <div key={className} className="class-sheet" style={{ marginBottom: "40px", pageBreakAfter: "always" }}>
        
        <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "2px solid #000", paddingBottom: "10px" }}>
          <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
          <h2 style={{ fontSize: "16px", margin: "5px 0" }}>FICHE DE NOTES</h2>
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
        
        <div style={{ marginTop: "30px", textAlign: "right", fontSize: "14px", fontWeight: "bold" }}>
           Signature du professeur : ......................................................
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <div className="no-print"><Sidebar /></div>

      <div style={{ flex: 1 }}>
        <div className="no-print"><Header title="Gestion des Notes" /></div>

        {/* --- BARRE D'ONGLETS PRO --- */}
        <div className="no-print" style={{ background: "white", borderBottom: "1px solid #e2e8f0", padding: "0 30px", display: "flex", gap: "20px" }}>
          <button onClick={() => setActiveTab("saisie")} style={{ padding: "15px 10px", background: "none", border: "none", borderBottom: activeTab === "saisie" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "saisie" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            <BookOpen size={18} /> Saisie des Notes
          </button>
          <button onClick={() => setActiveTab("validation")} style={{ padding: "15px 10px", background: "none", border: "none", borderBottom: activeTab === "validation" ? "3px solid #2563eb" : "3px solid transparent", color: activeTab === "validation" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle size={18} /> Validation & Clôture
          </button>
        </div>

        <div style={{ padding: "30px" }} className="print-padding-reset">
          
          {/* --- ONGLET SAISIE --- */}
          {activeTab === "saisie" && (
            <>
              <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
                
                <div style={{ display: "flex", gap: "10px" }}>
                  {/* Choix de la classe */}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "white", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                    <Filter size={16} color="#64748b" />
                    <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSubject(""); }} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "600", color: "#334155", minWidth: "200px" }}>
                      <option value="ALL">🌟 TOUTES LES CLASSES</option>
                      {classesList.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  {/* Choix de la matière */}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "white", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                    <BookOpen size={16} color="#64748b" />
                    <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "600", color: "#334155", minWidth: "200px" }}>
                      <option value="">Sélectionner une matière...</option>
                      {availableSubjects.map((a) => <option key={a.id} value={a.subject_id}>{a.subjectName}</option>)}
                    </select>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button onClick={handleSaveNotes} disabled={isSaving} style={{ display: "flex", alignItems: "center", gap: "8px", background: isSaving ? "#94a3b8" : "#16a34a", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: isSaving ? "not-allowed" : "pointer" }}>
                    <Save size={18} /> {isSaving ? "Enregistrement..." : "Enregistrer"}
                  </button>
                  <button onClick={() => window.print()} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <Printer size={18} /> Imprimer
                  </button>
                </div>
              </div>

              {/* Affichage des fiches */}
              <div id="grades-print">
                {loading ? (
                  <p style={{ textAlign: "center" }}>Chargement...</p>
                ) : selectedClass === "ALL" ? (
                  classesList.map((cls) => renderClassTable(cls))
                ) : selectedClass ? (
                  renderClassTable(selectedClass)
                ) : (
                  <p style={{ textAlign: "center", color: "#64748b" }}>Veuillez sélectionner une classe.</p>
                )}
              </div>
            </>
          )}

          {/* --- ONGLET VALIDATION (Placeholder) --- */}
          {activeTab === "validation" && (
            <div style={{ background: "white", padding: "40px", borderRadius: "12px", textAlign: "center", color: "#64748b" }}>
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