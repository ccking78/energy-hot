import sys,json,pdfplumber
with pdfplumber.open(sys.argv[1]) as pdf:
    parts=[]
    for index,page in enumerate(pdf.pages):
        parts.append("【第%d页】\n%s"%(index+1,page.extract_text() or ""))
        # Cells preserve multi-line names that a column-by-column text extraction can interleave.
        for table in page.extract_tables():
            parts.append("【该页表格】\n"+"\n".join(" ".join((cell or "").replace("\n","") for cell in row) for row in table))
    print("\n".join(parts))
