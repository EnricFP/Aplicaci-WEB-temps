Option Explicit

' ---------- Disposició d'una fulla de projecte ----------
Public Const FILA_CAP As Long = 8       ' capçalera de la taula de tasques
Public Const FILA_INI As Long = 9       ' primera tasca
Public Const FILA_FI As Long = 208      ' última fila (200 tasques)

Public Const C_ID As Long = 1
Public Const C_NOM As Long = 2
Public Const C_RESP As Long = 3
Public Const C_INICI As Long = 4
Public Const C_FI As Long = 5
Public Const C_DURADA As Long = 6
Public Const C_ESTAT As Long = 7
Public Const C_FIREAL As Long = 8
Public Const C_RETARD As Long = 9
Public Const C_PRED As Long = 10
Public Const C_SUCC As Long = 11
Public Const C_AVIS As Long = 12
Public Const C_OBS As Long = 13

Public Const E_PENDENT As String = "Pendent"
Public Const E_ENCURS As String = "En curs"
Public Const E_FINAL As String = "Finalitzada"

' ---------- Disposició del resum ----------
Public Const R_INI As Long = 8
Public Const R_FI As Long = 207
Public Const R_COLS As Long = 14

Private Const TITOL As String = "Gestió de projectes"

' ================= BOTONS DEL RESUM =================

Public Sub NouProjecte()
    Dim nom As String, ws As Worksheet
    nom = Trim(InputBox("Nom del nou projecte:", TITOL))
    If nom = "" Then Exit Sub
    If CompteProjectes() >= R_FI - R_INI + 1 Then
        MsgBox "S'ha arribat al màxim de projectes del resum.", vbExclamation, TITOL
        Exit Sub
    End If
    Set ws = CreaProjecte(nom)
    ws.Activate
    ws.Cells(5, 2).Select
End Sub

Public Sub EliminarProjecte()
    Dim codi As String, ws As Worksheet
    If ActiveSheet.CodeName = "wsResum" Then
        If ActiveCell.Row >= R_INI And ActiveCell.Row <= R_FI Then
            codi = CStr(wsResum.Cells(ActiveCell.Row, 1).Value)
        End If
    End If
    codi = Trim(InputBox("Codi del projecte que vols eliminar:", TITOL, codi))
    If codi = "" Then Exit Sub
    Set ws = BuscaProjecte(codi)
    If ws Is Nothing Then
        MsgBox "No existeix cap projecte amb el codi " & codi & ".", vbExclamation, TITOL
        Exit Sub
    End If
    If MsgBox("S'eliminarà la fulla '" & ws.Name & "' amb totes les seves tasques." & vbCrLf & _
              "Aquesta acció no es pot desfer. Vols continuar?", _
              vbYesNo + vbExclamation + vbDefaultButton2, TITOL) <> vbYes Then Exit Sub
    EsborraProjecte ws
End Sub

Public Sub ActualitzarTot()
    Dim ws As Worksheet, ev As Boolean
    ev = Application.EnableEvents
    On Error GoTo Fi
    Application.EnableEvents = False
    For Each ws In ThisWorkbook.Worksheets
        If EsProjecte(ws) Then
            RestauraFormules ws
            ActualitzaDependencies ws
        End If
    Next ws
    RefrescaResum
    Application.Calculate
Fi:
    Application.EnableEvents = ev
    If Err.Number <> 0 Then MsgBox "Error en actualitzar: " & Err.Description, vbExclamation, TITOL
End Sub

' ================= BOTONS DEL PROJECTE =================

Public Sub NovaTasca()
    Dim ws As Worksheet, f As Long
    Set ws = ActiveSheet
    If Not EsProjecte(ws) Then Exit Sub
    f = AfegeixTasca(ws)
    If f = 0 Then
        MsgBox "El projecte ja té el màxim de " & (FILA_FI - FILA_INI + 1) & " tasques.", vbExclamation, TITOL
    Else
        ws.Cells(f, C_NOM).Select
    End If
End Sub

Public Sub EliminarTasca()
    Dim ws As Worksheet, f As Long
    Set ws = ActiveSheet
    If Not EsProjecte(ws) Then Exit Sub
    f = ActiveCell.Row
    If f < FILA_INI Or f > FILA_FI Then f = 0
    If f > 0 Then
        If FilaBuida(ws, f) And CStr(ws.Cells(f, C_ID).Value) = "" Then f = 0
    End If
    If f = 0 Then
        MsgBox "Selecciona primer una cel·la de la tasca que vols eliminar.", vbInformation, TITOL
        Exit Sub
    End If
    If MsgBox("Vols eliminar la tasca " & ws.Cells(f, C_ID).Value & " - " & ws.Cells(f, C_NOM).Value & "?", _
              vbYesNo + vbQuestion + vbDefaultButton2, TITOL) <> vbYes Then Exit Sub
    If ws.FilterMode Then ws.ShowAllData
    EsborraTasca ws, f
End Sub

Public Sub AnarAlResum()
    wsResum.Activate
End Sub

' ================= PROJECTES =================

Public Function EsProjecte(ByVal ws As Object) As Boolean
    EsProjecte = False
    If TypeName(ws) <> "Worksheet" Then Exit Function
    If ws.CodeName = "wsPlantilla" Or ws.CodeName = "wsResum" Then Exit Function
    If ws.CodeName = "wsPersones" Or ws.CodeName = "wsInstruccions" Then Exit Function
    EsProjecte = (ws.Cells(3, 1).Text = "Codi" And ws.Cells(FILA_CAP, C_ID).Text = "ID" _
                  And ws.Cells(FILA_CAP, C_PRED).Text = "Predecessores")
End Function

Public Function CompteProjectes() As Long
    Dim ws As Worksheet, n As Long
    For Each ws In ThisWorkbook.Worksheets
        If EsProjecte(ws) Then n = n + 1
    Next ws
    CompteProjectes = n
End Function

Public Function BuscaProjecte(codi As String) As Worksheet
    Dim ws As Worksheet
    Set BuscaProjecte = Nothing
    For Each ws In ThisWorkbook.Worksheets
        If EsProjecte(ws) Then
            If UCase(Trim(CStr(ws.Cells(3, 2).Value))) = UCase(Trim(codi)) Then
                Set BuscaProjecte = ws
                Exit Function
            End If
        End If
    Next ws
End Function

Private Function SeguentCodi() As String
    Dim ws As Worksheet, s As String, m As Long
    For Each ws In ThisWorkbook.Worksheets
        If EsProjecte(ws) Then
            s = UCase(Trim(CStr(ws.Cells(3, 2).Value)))
            If s Like "P#*" Then
                If Val(Mid(s, 2)) > m Then m = Val(Mid(s, 2))
            End If
        End If
    Next ws
    SeguentCodi = "P" & Format(m + 1, "000")
End Function

Private Function FullaExisteix(nom As String) As Boolean
    Dim ws As Object
    For Each ws In ThisWorkbook.Sheets
        If UCase(ws.Name) = UCase(nom) Then
            FullaExisteix = True
            Exit Function
        End If
    Next ws
End Function

Private Function NomFulla(codi As String, nom As String) As String
    Dim s As String, i As Long, r As String, k As Long
    s = codi & " " & Replace(nom, "'", ChrW(8217))
    For i = 1 To Len(s)
        If InStr(":\/?*[]""", Mid(s, i, 1)) = 0 Then r = r & Mid(s, i, 1)
    Next i
    r = Trim(Left(Replace(r, "  ", " "), 31))
    s = r
    k = 2
    Do While FullaExisteix(s)
        s = Trim(Left(r, 27)) & " (" & k & ")"
        k = k + 1
    Loop
    NomFulla = s
End Function

Public Function CreaProjecte(nom As String) As Worksheet
    Dim ws As Worksheet, codi As String, ev As Boolean, nErr As Long, sErr As String
    ev = Application.EnableEvents
    On Error GoTo Fi
    Application.EnableEvents = False
    Application.ScreenUpdating = False
    codi = SeguentCodi()
    wsPlantilla.Visible = xlSheetVisible
    wsPlantilla.Copy After:=ThisWorkbook.Worksheets(ThisWorkbook.Worksheets.Count)
    Set ws = ThisWorkbook.Worksheets(ThisWorkbook.Worksheets.Count)
    ws.Name = NomFulla(codi, nom)
    ws.Cells(3, 2).Value = codi
    ws.Cells(4, 2).Value = nom
    RefrescaResum
    Set CreaProjecte = ws
Fi:
    nErr = Err.Number
    sErr = Err.Description
    wsPlantilla.Visible = xlSheetHidden
    Application.ScreenUpdating = True
    Application.EnableEvents = ev
    If nErr <> 0 Then Err.Raise nErr, TITOL, sErr
End Function

Public Sub EsborraProjecte(ws As Worksheet)
    Dim ev As Boolean, nErr As Long, sErr As String
    ev = Application.EnableEvents
    On Error GoTo Fi
    Application.EnableEvents = False
    Application.DisplayAlerts = False
    ws.Delete
    RefrescaResum
Fi:
    nErr = Err.Number
    sErr = Err.Description
    Application.DisplayAlerts = True
    Application.EnableEvents = ev
    If nErr <> 0 Then Err.Raise nErr, TITOL, sErr
End Sub

' Reescriu les files del resum: una per cada fulla de projecte, enllaçada amb fórmules
Public Sub RefrescaResum()
    Dim ws As Worksheet, f As Long, q As String, h As String
    f = R_INI
    For Each ws In ThisWorkbook.Worksheets
        If EsProjecte(ws) And f <= R_FI Then
            h = Replace(ws.Name, "'", "''")
            q = "='" & h & "'!"
            PosaFormula f, 1, q & "$B$3&"""""
            PosaFormula f, 2, "=HYPERLINK(""#'" & Replace(h, """", """""") & "'!A1"",'" & h & "'!$B$4&"""")"
            PosaFormula f, 3, q & "$B$5&"""""
            PosaFormula f, 4, q & "$B$6&"""""
            PosaFormula f, 5, q & "$D$4"
            PosaFormula f, 6, q & "$E$4"
            PosaFormula f, 7, q & "$G$4"
            PosaFormula f, 8, q & "$F$4"
            PosaFormula f, 9, q & "$H$4"
            PosaFormula f, 10, q & "$I$4"
            PosaFormula f, 11, q & "$J$4"
            PosaFormula f, 12, q & "$K$4"
            PosaFormula f, 13, q & "$L$4"
            PosaFormula f, 14, q & "$M$4"
            f = f + 1
        End If
    Next ws
    Do While f <= R_FI
        If Not wsResum.Cells(f, 1).HasFormula And CStr(wsResum.Cells(f, 1).Formula) = "" Then Exit Do
        wsResum.Range(wsResum.Cells(f, 1), wsResum.Cells(f, R_COLS)).ClearContents
        f = f + 1
    Loop
End Sub

Private Sub PosaFormula(f As Long, c As Long, s As String)
    If CStr(wsResum.Cells(f, c).Formula) <> s Then wsResum.Cells(f, c).Formula = s
End Sub
