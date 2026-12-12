package com.example.Kcsj.membership;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.*;
import java.util.stream.Collectors;
import static com.example.Kcsj.membership.MemberStore.*;
import static com.example.Kcsj.membership.MemberData.*;

/** Curated, consented biographies and business introductions. */
@RestController @Transactional
public class ShowcaseController {
    private final MemberStore store;
    private final MemberAuth auth;
    private final MediaService media;
    public ShowcaseController(MemberStore store, MemberAuth auth, MediaService media) { this.store=store; this.auth=auth; this.media=media; }

    private String kind(String value) { return choice(map("kind",value),"kind","talent","business"); }
    private List<Map<String,Object>> records(String kind, boolean published) {
        return store.all("showcase").stream()
            .filter(row -> s(row,"kind").equals(kind) && (!published || s(row,"status").equals("published")))
            .sorted(Comparator.comparing((Map<String,Object> row) -> s(row,"updatedAt")).reversed().thenComparing(row -> s(row,"id")))
            .collect(Collectors.toList());
    }
    private Map<String,Object> view(Map<String,Object> row, boolean management) {
        Map<String,Object> result=pick(row,"id","kind","name","title","organization","industry","city","hometown","summary","content","achievements","services","website","contact","coverId","source","status","revision","createdAt","updatedAt");
        if(management) result.put("consent",b(row,"consent"));
        return result;
    }
    @GetMapping("/showcases")
    public Map<String,Object> list(@RequestParam String kind, @RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="") String industry, @RequestParam(defaultValue="") String city) {
        String search=text(map("q",q),"q",0,100).toLowerCase(Locale.ROOT);
        String selectedIndustry=text(map("industry",industry),"industry",0,50), selectedCity=text(map("city",city),"city",0,60);
        List<Map<String,Object>> publicRows=records(kind(kind),true);
        List<Map<String,Object>> items=publicRows.stream()
            .filter(row -> selectedIndustry.isEmpty() || s(row,"industry").equals(selectedIndustry))
            .filter(row -> selectedCity.isEmpty() || s(row,"city").equals(selectedCity))
            .filter(row -> search.isEmpty() || Arrays.asList("name","title","organization","summary","industry","city","hometown","services","achievements").stream()
                .anyMatch(field -> s(row,field).toLowerCase(Locale.ROOT).contains(search)))
            .limit(500).map(row -> view(row,false)).collect(Collectors.toList());
        return ApiResponse.ok(map("items",items,"industries",facets(publicRows,"industry"),"cities",facets(publicRows,"city")));
    }
    private List<String> facets(List<Map<String,Object>> rows,String field) {
        return rows.stream().map(row -> s(row,field)).filter(value -> !value.isEmpty()).distinct().sorted().collect(Collectors.toList());
    }
    @GetMapping("/showcases/{id}")
    public Map<String,Object> detail(@PathVariable String id) {
        Map<String,Object> row=store.get("showcase",id);
        if(!s(row,"status").equals("published")) throw new ApiException(404,"这篇介绍尚未公开或已下架");
        return ApiResponse.ok(view(row,false));
    }
    @GetMapping("/admin/showcases")
    public Map<String,Object> manage(@RequestParam String kind,HttpServletRequest req) {
        auth.admin(req); return ApiResponse.ok(records(kind(kind),false).stream().limit(500).map(row -> view(row,true)).collect(Collectors.toList()));
    }
    @PostMapping("/admin/showcases")
    public Map<String,Object> create(@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites(); Map<String,Object> actor=auth.admin(req);
        String key=text(input,"requestId",1,80);
        try { if(!UUID.fromString(key).toString().equals(key)) throw new IllegalArgumentException(); }
        catch(IllegalArgumentException e) { throw new ApiException(400,"提交编号无效，请重新打开编辑页"); }
        Optional<Map<String,Object>> previous=store.all("showcase").stream().filter(row -> s(row,"requestId").equals(key)&&s(row,"createdBy").equals(s(actor,"id"))).findFirst();
        if(previous.isPresent()) {
            if(!Objects.equals(previous.get().get("requestPayload"),input)) throw new ApiException(409,"该次提交已保存，请刷新后编辑原介绍");
            return ApiResponse.ok(view(previous.get(),true));
        }
        String selectedKind=kind(text(input,"kind",1,40));
        if(records(selectedKind,false).size()>=500) throw new ApiException(409,"本栏目已达到500篇介绍，请编辑已有内容");
        Map<String,Object> row=map("id",id(),"kind",selectedKind,"requestId",key,"requestPayload",new LinkedHashMap<>(input),"createdBy",s(actor,"id"),"createdAt",now(),"revision",0);
        return save(row,input,actor);
    }
    @PutMapping("/admin/showcases/{id}")
    public Map<String,Object> update(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites(); Map<String,Object> actor=auth.admin(req),row=store.get("showcase",id);
        revision(input,row); return save(row,input,actor);
    }
    private void revision(Map<String,Object> input,Map<String,Object> row) {
        if(!(input.get("revision") instanceof Number)||((Number)input.get("revision")).doubleValue()!=((Number)row.get("revision")).longValue())
            throw new ApiException(409,"介绍已被其他管理员修改，请刷新后重新编辑");
    }
    private String website(Map<String,Object> input) {
        String value=text(input,"website",0,500); if(value.isEmpty()) return value;
        try {
            URI uri=URI.create(value);
            if(!Arrays.asList("https","http").contains(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null) throw new IllegalArgumentException();
        } catch(IllegalArgumentException e) { throw new ApiException(400,"网站链接须为完整的 http 或 https 地址"); }
        return value;
    }
    private Map<String,Object> save(Map<String,Object> row,Map<String,Object> input,Map<String,Object> actor) {
        String selectedKind=kind(text(input,"kind",1,40)),status=choice(input,"status","draft","published","withdrawn");
        if(!selectedKind.equals(s(row,"kind"))) throw new ApiException(400,"不能变更介绍所属栏目，请在目标栏目新建");
        boolean published=status.equals("published"),consent=flag(input,"consent");
        if(published&&!consent) throw new ApiException(400,"请先确认人物、企业及图片已获公开展示授权");
        Map<String,Object> values=map("name",text(input,"name",published?2:0,50),"title",text(input,"title",published?2:0,100),
            "organization",text(input,"organization",published&&selectedKind.equals("business")?2:0,150),
            "industry",text(input,"industry",published?2:0,50),"city",text(input,"city",published?2:0,60),"hometown",text(input,"hometown",0,80),
            "summary",text(input,"summary",published?10:0,300),"content",text(input,"content",published?20:0,10000),
            "achievements",text(input,"achievements",0,3000),"services",text(input,"services",0,3000),"website",website(input),
            "contact",text(input,"contact",0,200),"source",text(input,"source",published?2:0,500),"consent",consent,"status",status);
        String cover=text(input,"coverId",0,80);
        if(!cover.isEmpty()&&!cover.equals(s(row,"coverId"))) media.bindShowcase(cover,s(row,"id"),actor);
        if(!s(row,"coverId").isEmpty()&&!s(row,"coverId").equals(cover)) media.releaseShowcase(s(row,"coverId"),s(row,"id"));
        row.putAll(values); row.putAll(map("coverId",cover,"updatedAt",now(),"revision",((Number)row.get("revision")).longValue()+1));
        store.save("showcase",row); auth.audit(actor,"showcase."+status,s(row,"id"));
        return ApiResponse.ok(view(row,true));
    }
    @PostMapping("/admin/showcases/{id}/withdraw")
    public Map<String,Object> withdraw(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites(); Map<String,Object> actor=auth.admin(req),row=store.get("showcase",id);revision(input,row);
        row.putAll(map("status","withdrawn","updatedAt",now(),"revision",((Number)row.get("revision")).longValue()+1));
        store.save("showcase",row);auth.audit(actor,"showcase.withdrawn",id);return ApiResponse.ok(view(row,true));
    }
}
