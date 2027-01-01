import json,urllib.request,datetime
now=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
day=now.strftime('%Y-%m-%d'); iso=now.isoformat()+'Z'
def val(v):
    if isinstance(v,bool): return {'booleanValue':v}
    if isinstance(v,int): return {'integerValue':str(v)}
    if isinstance(v,float): return {'doubleValue':v}
    if isinstance(v,str): return {'stringValue':v}
    if v is None: return {'nullValue':None}
    if isinstance(v,list): return {'arrayValue':{'values':[val(x) for x in v]}}
    if isinstance(v,dict): return {'mapValue':{'fields':{k:val(x) for k,x in v.items()}}}
def put(col,id,d):
    body=json.dumps({'fields':{k:val(v) for k,v in d.items()}}).encode()
    req=urllib.request.Request(f'http://127.0.0.1:8094/v1/projects/demo-dfl/databases/(default)/documents/{col}?documentId={id}',data=body,method='POST',headers={'content-type':'application/json','Authorization':'Bearer owner'})
    try: urllib.request.urlopen(req)
    except Exception as e: print(col,id,e,e.read()[:200] if hasattr(e,'read') else '')
put('motoboys','mb1',{'id':'mb1','name':'Carlos Teste','active':True})
put('customers','c1',{'id':'c1','name':'Maria Exemplo','phone':'11900000001','address':'Rua das Flores, 100','neighborhood':'Centro','observation':'Cliente prefere interfone','createdAt':iso,'updated_at':iso})
put('customers','c2',{'id':'c2','name':'João Exemplo','phone':'11900000002','address':'Av. Brasil, 250','neighborhood':'Jardim','createdAt':iso,'updated_at':iso})
put('routes','r1',{'id':'r1','name':'Rota 1','status':'aberta','motoboy_id':'mb1','motoboy_name':'Carlos Teste','change_money':50,'created_at':iso,'operational_date':day,'updated_at':iso})
base={'route_id':'r1','origin':'loja','created_at':iso,'updated_at':iso,'completed':False,'operational_date':day}
put('deliveries','d1',{**base,'id':'d1','customer_id':'c1','customer_name':'Maria Exemplo','phone':'11900000001','value':58.5,'is_paid':False,'payment_method':'dinheiro','change_for':100,'address_string':'Rua das Flores, 100 - Centro','maps_link':'','order_id':'1042'})
put('deliveries','d2',{**base,'id':'d2','customer_id':'c2','customer_name':'João Exemplo','phone':'11900000002','value':42.0,'is_paid':False,'payment_method':'pix','payment_state':'collect_on_delivery','address_string':'Av. Brasil, 250 - Jardim','maps_link':'','order_id':'1043','origin':'whatsapp'})
put('deliveries','d3',{**base,'id':'d3','customer_id':'c1','customer_name':'Maria Exemplo','phone':'11900000001','value':31.0,'is_paid':True,'payment_method':'cartao','address_string':'Rua das Flores, 100 - Centro','maps_link':'','order_id':'1044'})
print('seeded',day)
# Cenários EN07/EN10: rota 3 (duas paradas, pagas) e rota 4 com um pedido para preparo.
put('routes','r3',{'id':'r3','name':'Rota 3','status':'aberta','motoboy_id':'mb1','motoboy_name':'Carlos Teste','change_money':0,'created_at':iso,'operational_date':day,'updated_at':iso})
for i,(cid,n) in enumerate([('c1','Maria Exemplo'),('c2','João Exemplo')]):
    put('deliveries','e%d'%i,{**base,'route_id':'r3','id':'e%d'%i,'customer_id':cid,'customer_name':n,'phone':'1190000000%d'%i,'value':40.0,'is_paid':True,'payment_method':'cartao','address_string':'Rua %d, 10 - Centro'%(i+1),'maps_link':'','order_id':'900%d'%i})
put('routes','r4',{'id':'r4','name':'Rota 4','status':'aberta','motoboy_id':'mb1','motoboy_name':'Carlos Teste','change_money':0,'created_at':iso,'operational_date':day,'updated_at':iso})
put('deliveries','k1',{**base,'route_id':'r4','id':'k1','customer_id':'c1','customer_name':'Maria Exemplo','phone':'11900000001','value':50.0,'is_paid':False,'payment_method':'dinheiro','address_string':'Rua das Flores, 178 - Centro','maps_link':'','order_id':'1060','manual_order_items':'5x Uai'})
