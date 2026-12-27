Option Explicit

Private Const SEP_PERS As String = "; "
Private Const SEP_ID As String = ", "

Private mAdreca As String   ' última cel·la seleccionada i el seu valor,
Private mValor As String    ' per poder acumular persones responsables

' ================= ESDEVENIMENTS (cridats des de ThisWorkbook) =================

Public Sub CapturaValor(ByVal ws As Worksheet, ByVal cel As Range)
    mAdreca = ws.Name & "!" & cel.Cells(1, 1).Address
    mValor = CStr(cel.Cells(1, 1).Formula)
End Sub

Public Sub TractaCanvi(ByVal ws As Worksheet, ByVal Target As Range)
    Dim zona As Range, cel As Range, ev As Boolean
    Set zona = Application.Intersect(Target, ws.Range(ws.Cells(FILA_INI, 1), ws.Cells(FILA_FI, C_OBS)))
    If zona Is Nothing Then Exit Sub
    ev = Application.EnableEvents
    On Error GoTo Fi
    Application.EnableEvents = False
    For Each cel In zona.Cells
        Select Case cel.Column
            Case C_NOM: CanviNom ws, cel.Row
            Case C_RESP: If zona.Cells.Count = 1 Then CanviResponsable ws, cel
            Case C_ESTAT: CanviEstat ws, cel.Row
            Case C_FIREAL: CanviFiReal ws, cel.Row
            Case C_PRED: Posa cel, NormalitzaPred(CStr(cel.Value))
            Case C_DURADA, C_RETARD: PosaFormulesFila ws, cel.Row
        End Select
    Next cel
    ActualitzaDependencies ws
    CapturaValor ws, Target
Fi:
    Application.EnableEvents = ev
    If Err.Number <> 0 Then MsgBox "Error en tractar el canvi: " & Err.Description, vbExclamation, "Gestió de projectes"
End Sub

Private Sub CanviNom(ws As Worksheet, f As Long)
    If CStr(ws.Cells(f, C_NOM).Value) <> "" Then
        If CStr(ws.Cells(f, C_ID).Value) = "" Then ws.Cells(f, C_ID).Value = SeguentID(ws)
        If CStr(ws.Cells(f, C_ESTAT).Value) = "" Then ws.Cells(f, C_ESTAT).Value = E_PENDENT
    ElseIf FilaBuida(ws, f) Then
        ws.Cells(f, C_ID).ClearContents
        ws.Cells(f, C_ESTAT).ClearContents
        ws.Cells(f, C_FIREAL).ClearContents
    End If
End Sub

' Cada persona triada al desplegable s'afegeix a les que ja hi havia; si ja hi era, es treu
Private Sub CanviResponsable(ws As Worksheet, cel As Range)
    Dim nou As String, p As Variant, i As Long, r As String, hiEra As Boolean
    nou = Trim(CStr(cel.Value))
    If mAdreca <> ws.Name & "!" & cel.Address Then Exit Sub
    If nou = "" Or mValor = "" Or nou = mValor Then Exit Sub
    If InStr(nou, ";") > 0 Then Exit Sub
    If Not EsPersona(nou) Then Exit Sub
    p = Split(mValor, ";")
    For i = LBound(p) To UBound(p)
        If UCase(Trim(p(i))) = UCase(nou) Then
            hiEra = True
        ElseIf Trim(p(i)) <> "" Then
            r = r & IIf(r = "", "", SEP_PERS) & Trim(p(i))
        End If
    Next i
    If Not hiEra Then r = r & IIf(r = "", "", SEP_PERS) & nou
    cel.Value = r
End Sub

Private Function EsPersona(nom As String) As Boolean
    Dim f As Long
    For f = 5 To 104
        If UCase(Trim(CStr(wsPersones.Cells(f, 1).Value))) = UCase(nom) Then
            EsPersona = True
            Exit Function
        End If
    Next f
End Function

Private Sub CanviEstat(ws As Worksheet, f As Long)
    If CStr(ws.Cells(f, C_ESTAT).Value) = E_FINAL Then
        If CStr(ws.Cells(f, C_FIREAL).Value) = "" Then ws.Cells(f, C_FIREAL).Value = Date
    ElseIf CStr(ws.Cells(f, C_FIREAL).Value) <> "" Then
        ws.Cells(f, C_FIREAL).ClearContents
    End If
End Sub

Private Sub CanviFiReal(ws As Worksheet, f As Long)
    If CStr(ws.Cells(f, C_FIREAL).Value) <> "" Then Posa ws.Cells(f, C_ESTAT), E_FINAL
End Sub

' ================= TASQUES =================

Public Function FilaBuida(ws As Worksheet, f As Long) As Boolean
    FilaBuida = (CStr(ws.Cells(f, C_NOM).Value) & CStr(ws.Cells(f, C_RESP).Value) & _
                 CStr(ws.Cells(f, C_INICI).Value) & CStr(ws.Cells(f, C_FI).Value) & _
                 CStr(ws.Cells(f, C_PRED).Value) & CStr(ws.Cells(f, C_OBS).Value) = "")
End Function

Public Function SeguentID(ws As Worksheet) As String
    Dim f As Long, m As Long, s As String
    For f = FILA_INI To FILA_FI
        s = UCase(CStr(ws.Cells(f, C_ID).Value))
        If s Like "T#*" Then
            If Val(Mid(s, 2)) > m Then m = Val(Mid(s, 2))
        End If
    Next f
    SeguentID = "T" & Format(m + 1, "00")
End Function

' Prepara la primera fila lliure després de l'última tasca. Retorna 0 si no hi ha lloc
Public Function AfegeixTasca(ws As Worksheet) As Long
    Dim f As Long, ev As Boolean
    f = FILA_FI
    Do While f >= FILA_INI
        If CStr(ws.Cells(f, C_ID).Value) <> "" Or Not FilaBuida(ws, f) Then Exit Do
        f = f - 1
    Loop
    f = f + 1
    If f > FILA_FI Then
        AfegeixTasca = 0
        Exit Function
    End If
    ev = Application.EnableEvents
    Application.EnableEvents = False
    ws.Cells(f, C_ID).Value = SeguentID(ws)
    ws.Cells(f, C_ESTAT).Value = E_PENDENT
    Application.EnableEvents = ev
    AfegeixTasca = f
End Function

' Elimina la tasca, puja les següents i la treu de les predecessores de les altres
Public Sub EsborraTasca(ws As Worksheet, fila As Long)
    Dim f As Long, c As Variant, id As String, ultima As Long, ev As Boolean
    Dim p As Variant, i As Long, r As String
    ev = Application.EnableEvents
    On Error GoTo Fi
    Application.EnableEvents = False
    id = UCase(CStr(ws.Cells(fila, C_ID).Value))
    ultima = FILA_FI
    Do While ultima > fila
        If CStr(ws.Cells(ultima, C_ID).Value) <> "" Or Not FilaBuida(ws, ultima) Then Exit Do
        ultima = ultima - 1
    Loop
    For Each c In Array(C_ID, C_NOM, C_RESP, C_INICI, C_FI, C_ESTAT, C_FIREAL, C_PRED, C_OBS)
        For f = fila To ultima - 1
            If CStr(ws.Cells(f + 1, c).Value) = "" Then
                ws.Cells(f, c).ClearContents
            Else
                ws.Cells(f, c).Value = ws.Cells(f + 1, c).Value
            End If
        Next f
        ws.Cells(ultima, c).ClearContents
    Next c
    If id <> "" Then
        For f = FILA_INI To ultima
            If CStr(ws.Cells(f, C_PRED).Value) <> "" Then
                r = ""
                p = Split(NormalitzaPred(CStr(ws.Cells(f, C_PRED).Value)), SEP_ID)
                For i = LBound(p) To UBound(p)
                    If p(i) <> id Then r = r & IIf(r = "", "", SEP_ID) & p(i)
                Next i
                Posa ws.Cells(f, C_PRED), r
            End If
        Next f
    End If
    ActualitzaDependencies ws
Fi:
    Application.EnableEvents = ev
    If Err.Number <> 0 Then MsgBox "Error en eliminar la tasca: " & Err.Description, vbExclamation, "Gestió de projectes"
End Sub

' ================= FÓRMULES =================

Public Sub PosaFormulesFila(ws As Worksheet, f As Long)
    Dim s As String
    s = "=IF(OR(D" & f & "="""",E" & f & "=""""),"""",E" & f & "-D" & f & "+1)"
    If CStr(ws.Cells(f, C_DURADA).Formula) <> s Then ws.Cells(f, C_DURADA).Formula = s
    s = "=IF(E" & f & "="""",0,IF(G" & f & "=""Finalitzada"",IF(H" & f & "="""",0,MAX(0,H" & f & "-E" & f & ")),MAX(0,TODAY()-E" & f & ")))"
    If CStr(ws.Cells(f, C_RETARD).Formula) <> s Then ws.Cells(f, C_RETARD).Formula = s
End Sub

Public Sub RestauraFormules(ws As Worksheet)
    Dim f As Long
    For f = FILA_INI To FILA_FI
        PosaFormulesFila ws, f
    Next f
End Sub

' ================= DEPENDÈNCIES =================

' Accepta "1,3", "t1; T3" o "T01 T03" i ho deixa com "T01, T03"
Public Function NormalitzaPred(ByVal s As String) As String
    Dim p As Variant, i As Long, t As String, r As String
    s = Replace(Replace(Replace(Replace(s, ";", " "), ",", " "), vbLf, " "), vbCr, " ")
    p = Split(Trim(s), " ")
    For i = LBound(p) To UBound(p)
        t = UCase(Trim(p(i)))
        If t <> "" Then
            If t Like "T#*" Then t = Mid(t, 2)
            If Not (t Like "*[!0-9]*") Then t = "T" & Format(Val(t), "00")
            If InStr(SEP_ID & r & SEP_ID, SEP_ID & t & SEP_ID) = 0 Then
                r = r & IIf(r = "", "", SEP_ID) & t
            End If
        End If
    Next i
    NormalitzaPred = r
End Function

' Omple les columnes "Successores" i "Avisos" a partir de les predecessores
Public Sub ActualitzaDependencies(ws As Worksheet)
    Dim v As Variant, n As Long, i As Long, j As Long, k As Long, f As Long
    Dim p As Variant, trobat As Boolean, a As String, fiPred As Variant
    Dim nPred() As Long, prd() As Long, succ() As String, avis() As String
    Dim noFin As String, abans As String

    v = ws.Range(ws.Cells(FILA_INI, 1), ws.Cells(FILA_FI, C_OBS)).Value
    n = FILA_FI - FILA_INI + 1
    ReDim nPred(1 To n)
    ReDim prd(1 To n, 1 To n)
    ReDim succ(1 To n)
    ReDim avis(1 To n)

    ' 1) Predecessores -> successores
    For i = 1 To n
        If CStr(v(i, C_ID)) <> "" And CStr(v(i, C_PRED)) <> "" Then
            p = Split(NormalitzaPred(CStr(v(i, C_PRED))), SEP_ID)
            For k = LBound(p) To UBound(p)
                trobat = False
                For j = 1 To n
                    If UCase(CStr(v(j, C_ID))) = p(k) Then
                        trobat = True
                        If nPred(i) < n Then
                            nPred(i) = nPred(i) + 1
                            prd(i, nPred(i)) = j
                        End If
                        succ(j) = succ(j) & IIf(succ(j) = "", "", SEP_ID) & CStr(v(i, C_ID))
                        Exit For
                    End If
                Next j
                If Not trobat Then Afegeix avis(i), "No existeix la tasca " & p(k)
            Next k
        End If
    Next i

    ' 2) Avisos
    For i = 1 To n
        If CStr(v(i, C_ID)) <> "" Then
            For j = 1 To i - 1
                If CStr(v(j, C_ID)) = CStr(v(i, C_ID)) Then
                    Afegeix avis(i), "ID repetit"
                    Exit For
                End If
            Next j
            If EsData(v(i, C_INICI)) And EsData(v(i, C_FI)) Then
                If v(i, C_FI) < v(i, C_INICI) Then Afegeix avis(i), "La data de fi és anterior a l'inici"
            End If
            If nPred(i) > 0 Then
                If HiHaCicle(i, n, nPred, prd) Then
                    Afegeix avis(i), "Dependència circular"
                Else
                    noFin = ""
                    abans = ""
                    For k = 1 To nPred(i)
                        j = prd(i, k)
                        If CStr(v(j, C_ESTAT)) = E_FINAL And EsData(v(j, C_FIREAL)) Then
                            fiPred = v(j, C_FIREAL)
                        Else
                            fiPred = v(j, C_FI)
                        End If
                        If CStr(v(j, C_ESTAT)) <> E_FINAL Then noFin = noFin & IIf(noFin = "", "", SEP_ID) & CStr(v(j, C_ID))
                        If EsData(v(i, C_INICI)) And EsData(fiPred) Then
                            If v(i, C_INICI) < fiPred Then abans = abans & IIf(abans = "", "", SEP_ID) & CStr(v(j, C_ID))
                        End If
                    Next k
                    If abans <> "" Then Afegeix avis(i), "Comença abans que acabi " & abans
                    If noFin <> "" Then
                        If CStr(v(i, C_ESTAT)) = E_ENCURS Or CStr(v(i, C_ESTAT)) = E_FINAL Then
                            Afegeix avis(i), "Iniciada sense finalitzar " & noFin
                        Else
                            Afegeix avis(i), "En espera de " & noFin
                        End If
                    End If
                End If
            End If
        End If
    Next i

    ' 3) Només s'escriuen les cel·les que canvien
    For i = 1 To n
        f = FILA_INI + i - 1
        If CStr(v(i, C_SUCC)) <> succ(i) Then Posa ws.Cells(f, C_SUCC), succ(i)
        If CStr(v(i, C_AVIS)) <> avis(i) Then Posa ws.Cells(f, C_AVIS), avis(i)
    Next i
End Sub

' Cert si, seguint les predecessores de la tasca "ini", s'hi torna a arribar
Private Function HiHaCicle(ini As Long, n As Long, nPred() As Long, prd() As Long) As Boolean
    Dim vist() As Boolean, cua() As Long, a As Long, b As Long, k As Long, j As Long
    ReDim vist(1 To n)
    ReDim cua(1 To n + 1)
    HiHaCicle = False
    a = 1
    b = 1
    cua(1) = ini
    Do While a <= b
        For k = 1 To nPred(cua(a))
            j = prd(cua(a), k)
            If j = ini Then
                HiHaCicle = True
                Exit Function
            End If
            If Not vist(j) Then
                vist(j) = True
                b = b + 1
                cua(b) = j
            End If
        Next k
        a = a + 1
    Loop
End Function

Private Function EsData(x As Variant) As Boolean
    EsData = False
    If IsEmpty(x) Then Exit Function
    EsData = (IsDate(x) Or IsNumeric(x))
End Function

Private Sub Afegeix(ByRef s As String, t As String)
    s = s & IIf(s = "", "", "; ") & t
End Sub

Private Sub Posa(cel As Range, s As String)
    If CStr(cel.Value) = s Then Exit Sub
    If s = "" Then
        cel.ClearContents
    Else
        cel.Value = s
    End If
End Sub
