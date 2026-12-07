import openpyxl, datetime, subprocess, os
from reportlab.pdfgen import canvas
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('fx', exist_ok=True)
open('fx/nubank.csv','w').write('Data,Valor,Identificador,Descrição\n01/11/2026,2500.00,aaaaaaaa-1111-2222,Transferência recebida pelo Pix - EMPRESA XPTO LTDA - salario\n03/11/2026,-45.90,bbbbbbbb-1111-2222,Compra no débito - IFOOD *RESTAURANTE\n03/11/2026,-12.00,cccccccc-1111-2222,Compra no débito - PADARIA DO ZE\n05/11/2026,-300.00,dddddddd-1111-2222,Transferência enviada pelo Pix - Maria Teste Silva - Banco Inter\n')
open('fx/inter.csv','w',encoding='latin-1').write(' Extrato Conta Corrente \nConta ;123\nPeríodo ;01/11/2026 a 30/11/2026\n\nData Lançamento;Histórico;Descrição;Valor;Saldo\n05/11/2026;Pix recebido;Maria Teste Silva Nubank;300,00;1.300,00\n06/11/2026;Compra no débito;POSTO IPIRANGA;-80,50;1.219,50\n07/11/2026;Tarifa;Tarifa pacote de serviços;-14,90;1.204,60\n')
open('fx/extrato.ofx','w').write('''OFXHEADER:100
DATA:OFXSGML

<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKACCTFROM><BANKID>0341<ACCTID>1</BANKACCTFROM><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261110143000[-3:BRT]<TRNAMT>-150.35<FITID>X1<MEMO>SUPERMERCADO BOM PRECO
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261112<TRNAMT>180.00<FITID>X2<MEMO>PIX RECEBIDO BUFFET ESTRELA
</STMTTRN>
</BANKTRANLIST><LEDGERBAL><BALAMT>1029.65<DTASOF>20261112</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>''')
wb=openpyxl.Workbook(); ws=wb.active
ws.append(['Extrato Bradesco']); ws.append(['Data','Histórico','Crédito (R$)','Débito (R$)','Saldo (R$)'])
ws.append(['SALDO ANTERIOR','','','',1000])
ws.append([datetime.datetime(2026,11,2),'DROGARIA SAO PAULO',None,-32.5,967.5])
ws.append([datetime.datetime(2026,11,4),'RENDIMENTO POUPANÇA',3.21,None,970.71])
ws.append([datetime.datetime(2026,11,9),'CONTA DE LUZ ENEL',None,-120,850.71])
wb.save('fx/bradesco.xlsx')
os.makedirs('fx/xls', exist_ok=True)
subprocess.run(['soffice','--headless','--convert-to','xls:MS Excel 97','--outdir','fx/xls','fx/bradesco.xlsx'],check=True,capture_output=True)
def pdf(name, lines):
    c=canvas.Canvas(name)
    y=800
    for l in lines:
        x=40
        for i,part in enumerate(l.split('|')):
            if len(l.split('|'))>1: x=[40,120,400,500][i]
            c.drawString(x,y,part)
        y-=18
    c.save()
pdf('fx/generico.pdf',['Banco Santander - Extrato de conta corrente 2026','Data|Descrição|Valor|Saldo','SALDO ANTERIOR| | |1.000,00','02/11|PIX ENVIADO JOAO|50,00 -|950,00','03/11|PIX RECEBIDO ACADEMIA|200,00|1.150,00','04/11|NETFLIX.COM|39,90|1.110,10','10/11|MOVIMENTO XYZ|25,00'])
pdf('fx/nustyle.pdf',['Nu Pagamentos S.A. Extrato 2026','01 NOV 2026 Total de entradas + 500,00','Transferência recebida pelo Pix Fulano 500,00','Total de saídas - 62,40','Compra no débito Supermercado Dia 62,40','02 NOV 2026 Total de saídas - 20,00','Compra no débito Lanchonete Boa 20,00','Saldo do dia 417,60'])
pdf('fx/fatura.pdf',['Fatura do cartão Nubank','Vencimento: 10/12/2026   Limite total R$ 3.000,00','05 NOV Shopee *Loja R$ 89,90','12 NOV Magazine Luiza - Parcela 2/6 R$ 150,00','15 NOV Pagamento recebido -R$ 400,00'])
