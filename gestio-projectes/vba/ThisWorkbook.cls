Option Explicit

Private Sub Workbook_Open()
    ActualitzarTot
End Sub

Private Sub Workbook_SheetActivate(ByVal Sh As Object)
    If Application.CutCopyMode <> 0 Then Exit Sub
    If Sh.CodeName = "wsResum" Then
        RefrescaResum
    ElseIf EsProjecte(Sh) Then
        CapturaValor Sh, ActiveCell
    End If
End Sub

Private Sub Workbook_SheetSelectionChange(ByVal Sh As Object, ByVal Target As Range)
    If EsProjecte(Sh) Then CapturaValor Sh, Target
End Sub

Private Sub Workbook_SheetChange(ByVal Sh As Object, ByVal Target As Range)
    If EsProjecte(Sh) Then TractaCanvi Sh, Target
End Sub
