import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { Printer, Filter, BookOpen, Save, CheckCircle } from "lucide-react";

export default function Grades() {
  // --- ÉTATS POUR LES ONGLETS ET FILTRES ---
  const [activeTab, setActiveTab] = useState("saisie"); // "saisie", "validation", "bulletins"
  
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]); // Pour lier prof -> matière -> classe
  
  const [loading, setLoading] = useState(true);
  
  // Sélections
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  
  // Stocke les notes tapées : { "id_eleve": { devoir: 12, compo: 15 } }
  const [notesData, setNotesData] = useState({});

  // --- CHARGEMENT DES DONNÉES ---
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      
      // 1. Élèves
      const { data: studentsData } = await supabase.from("students").select("*").order("nom", { ascending: true });
      if (studentsData) {
        setStudents(studentsData);
        if (studentsData.length > 0 && studentsData[0].classe) {
          setSelectedClass(studentsData[0].classe);
        }
      }

      // 2. Matières
      const { data: subjectsData } = await supabase.from("matieres").select("*").order("name", { ascending: true });
      if (subjectsData) setSubjects(subjectsData);

      // 3. Affectations (pour savoir quelle matière est enseignée dans quelle classe)
      const { data: assignData } = await supabase.from("teacher_assignments").select("*");
      if (assignData) setAssignments(assignData);

      setLoading(false);
    };
    fetchData();
  }, []);

  // Liste des classes uniques
  const classesList = [...new Set(students.map((s) => s.classe).filter(Boolean))].sort();

  // Filtrer les matières disponibles pour la classe sélectionnée
  const availableSubjects = assignments
    .filter(a => a.class_name === selectedClass)
    .map(a => {
      const subjectInfo = subjects.find(s => s.id === a.subject_id);
      return { ...a, subjectName: subjectInfo ? subjectInfo.name : "Inconnue" };
    });

  // --- GESTION DES NOTES ---
  const handleNoteChange = (studentId, field, value) => {
    const numValue = parseFloat(value) || "";
    setNotesData((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [field]: numValue,
      },
    }));
  };

  const calculateMoyenne = (studentId) => {
    const studentNotes = notesData[studentId] || {};
    const devoir = parseFloat(studentNotes.devoir) || 0;
    const compo = parseFloat(studentNotes.compo) || 0;

    const hasNotes = studentNotes.devoir || studentNotes.compo;
    const moyenne = (devoir + compo) / 2;

    return hasNotes ? moyenne.toFixed(2) : "";
  };

  // Sauvegarde des notes (Simulation pour l'instant)
  const handleSaveNotes = () => {
    alert("Fonction d'enregistrement dans la base de données à venir à la prochaine étape !");
  };

  // --- RENDU DU TABLEAU DE SAISIE ---
  const renderClassTable = (className) => {
    const classStudents = students.filter((s) => s.classe === className);
    if (classStudents.length === 0) return null;

    return (
      <div key={className} className="class-sheet" style={{ marginBottom: "40px", pageBreakAfter: "always" }}>
        
        {/* En-tête de la fiche */}
        <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "2px solid #000", paddingBottom: "10px" }}>
          <h1 style={{ fontSize: "20px", fontWeight: "bold", margin: 0 }}>LYCÉE TECHNIQUE BETHEL</h1>
          <h2 style={{ fontSize: "16px", margin: "5px 0" }}>FICHE DE NOTES</h2>
          <p style={{ fontSize: "14px", fontWeight: "bold", margin: 0 }}>CLASSE : {className}</p>
          <p style={{ fontSize: "13px", margin: "5px 0 0 0", fontStyle: "italic" }}>
            Matière : <span style={{ fontWeight: "bold" }}>{availableSubjects.find(s => s.id === selectedSubject)?.subjectName || "...................."}</span>
          </p>
        </div>

        {/* Tableau */}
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
                    <input className="no-print-border" type="number" step="0.25" value={studentNotes.devoir || ""} onChange={(e) => handleNoteChange(s.id, 'devoir', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
                  </td>
                  <td style={{ border: "1px solid #000", padding: "2px" }}>
                    <input className="no-print-border" type="number" step="0.25" value={studentNotes.compo || ""} onChange={(e) => handleNoteChange(s.id, 'compo', e.target.value)} style={{ width: "100%", border: "none", textAlign: "center", outline: "none", background: "transparent" }} />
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
      <div className="no-print">
        <Sidebar />
      </div>

      <div style={{ flex: 1 }}>
        <div className="no-print">
          <Header title="Gestion des Notes" />
        </div>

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
              {/* Barre d'outils de sélection */}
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

                  {/* Choix de la matière (filtré par classe) */}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", background: "white", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                    <BookOpen size={16} color="#64748b" />
                    <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} style={{ border: "none", outline: "none", background: "transparent", fontSize: "14px", fontWeight: "600", color: "#334155", minWidth: "200px" }}>
                      <option value="">Sélectionner une matière...</option>
                      {availableSubjects.map((a) => <option key={a.id} value={a.id}>{a.subjectName}</option>)}
                    </select>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button onClick={handleSaveNotes} style={{ display: "flex", alignItems: "center", gap: "8px", background: "#16a34a", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <Save size={18} /> Enregistrer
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

      {/* Règles CSS d'impression */}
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