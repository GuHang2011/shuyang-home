package com.example.Kcsj;

import com.example.Kcsj.membership.*;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.http.HttpMethod;
import java.util.*;
import java.util.concurrent.*;
import java.io.ByteArrayOutputStream;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import static com.example.Kcsj.membership.MemberStore.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:showcase-tests;DB_CLOSE_DELAY=-1","shuyang.admin-password=TestInitialAdmin2026","shuyang.data-key="})
@AutoConfigureMockMvc
class ShowcaseTests {
    @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired JdbcTemplate jdbc; @Autowired MemberStore store; @Autowired MemberAuth auth;
    String admin; int sequence;
    @BeforeEach void setup() throws Exception {
        jdbc.update("DELETE FROM syh_record");jdbc.update("DELETE FROM syh_session");jdbc.update("DELETE FROM syh_attachment");auth.bootstrap();sequence=0;
        String token=s(data(call("POST","/auth/login",null,map("username","admin","password","TestInitialAdmin2026"),200)),"token");
        admin=s(data(call("POST","/auth/password",token,map("oldPassword","TestInitialAdmin2026","newPassword","ChangedShowcase2026"),200)),"token");
    }
    MockHttpServletRequestBuilder requestFor(String method,String path,String token,Object body) throws Exception {
        MockHttpServletRequestBuilder req=request(HttpMethod.valueOf(method),path).with(r->{r.setRemoteAddr(UUID.randomUUID().toString());return r;});
        if(token!=null)req.header("Authorization","Bearer "+token);if(body!=null)req.contentType("application/json").content(json.writeValueAsBytes(body));return req;
    }
    @SuppressWarnings("unchecked") Map<String,Object> call(String method,String path,String token,Object body,int expected) throws Exception {
        return json.readValue(mvc.perform(requestFor(method,path,token,body)).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8),Map.class);
    }
    @SuppressWarnings("unchecked") Map<String,Object> data(Map<String,Object> result){return (Map<String,Object>)result.get("data");}
    @SuppressWarnings("unchecked") List<Map<String,Object>> items(Map<String,Object> result){return (List<Map<String,Object>>)data(result).get("items");}
    @SuppressWarnings("unchecked") Map<String,Object> member(String role,String state) throws Exception {
        Map<String,Object> result=data(call("POST","/auth/register",null,map("phone","1380000"+String.format("%04d",++sequence),"password","TestMemberPassword2026","name","测试栏目会员","hometown","沭阳沭城","district","苏州吴中","consent",true,"volunteer",false,"directoryVisible",false,"phoneVisible",false),200));
        Map<String,Object> user=store.get("user",s((Map<String,Object>)result.get("user"),"id"));user.putAll(map("role",role,"status",state));store.save("user",user);
        return map("id",s(user,"id"),"token",s(result,"token"));
    }
    Map<String,Object> input(String kind,String status) {
        return map("requestId",id(),"kind",kind,"name","测试人物","title","技术负责人","organization","测试科技企业","industry","科技研发","city","苏州","hometown","沭阳沭城","summary","这里是用于测试的人物简介与企业背景。","content","这是一篇用于自动化测试的人物详细介绍，验证公开展示前的审核流程。","achievements","测试专业成果","services","技术咨询","website","https://example.com/company","contact","经授权公开的工作邮箱","source","本人授权供稿","consent",true,"coverId","","status",status);
    }
    Map<String,Object> create(Map<String,Object> body) throws Exception {return data(call("POST","/admin/showcases",admin,body,200));}
    Map<String,Object> update(Map<String,Object> row,Map<String,Object> body) throws Exception {
        body.put("revision",row.get("revision"));return data(call("PUT","/admin/showcases/"+s(row,"id"),admin,body,200));
    }
    byte[] png() throws Exception {ByteArrayOutputStream output=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(2,2,BufferedImage.TYPE_INT_RGB),"png",output);return output.toByteArray();}
    @SuppressWarnings("unchecked") String upload(String token,String scope,int expected) throws Exception {
        Map<String,Object> response=json.readValue(mvc.perform(multipart("/media/upload").file(new MockMultipartFile("file","portrait.png","image/png",png())).param("scope",scope).header("Authorization","Bearer "+token)).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8),Map.class);
        return response.get("data") instanceof Map?s(data(response),"id"):"";
    }
    void image(String id,String token,int expected) throws Exception {
        MockHttpServletRequestBuilder req=get("/media/"+id);if(token!=null)req.header("Authorization","Bearer "+token);mvc.perform(req).andExpect(status().is(expected));
    }

    @Test void onlyApprovedAdministratorsCanEditAndUpload() throws Exception {
        call("GET","/admin/showcases?kind=talent",null,null,401);
        Map<String,Object> row=create(input("talent","draft"));String path="/admin/showcases/"+s(row,"id");
        for(String role:Arrays.asList("member","moderator","organizer")) {
            String token=s(member(role,"approved"),"token");call("GET","/admin/showcases?kind=talent",token,null,403);
            call("POST","/admin/showcases",token,input("talent","published"),403);call("PUT",path,token,input("talent","draft"),403);
            call("POST",path+"/withdraw",token,map("revision",1),403);upload(token,"showcase",403);
        }
        String pending=s(member("admin","pending"),"token");call("GET","/admin/showcases?kind=talent",pending,null,403);upload(pending,"showcase",403);
        String ordinaryAdmin=s(member("admin","approved"),"token");call("POST","/admin/showcases",ordinaryAdmin,input("business","published"),200);
    }
    @Test void draftPublishWithdrawAndProjectionsProtectUnpublishedData() throws Exception {
        Map<String,Object> body=input("talent","draft"),row=create(body);String detail="/showcases/"+s(row,"id");
        assertTrue(items(call("GET","/showcases?kind=talent",null,null,200)).isEmpty());call("GET",detail,null,null,404);call("GET",detail,admin,null,404);
        body.put("status","published");row=update(row,body);Map<String,Object> shown=data(call("GET",detail,null,null,200));assertEquals("测试人物",shown.get("name"));
        assertFalse(shown.containsKey("consent"));assertFalse(shown.containsKey("createdBy"));assertFalse(shown.containsKey("requestId"));assertFalse(shown.containsKey("requestPayload"));
        assertEquals(1,items(call("GET","/showcases?kind=talent",null,null,200)).size());
        call("POST","/admin/showcases/"+s(row,"id")+"/withdraw",admin,map("revision",row.get("revision")),200);
        call("GET",detail,null,null,404);assertTrue(items(call("GET","/showcases?kind=talent",null,null,200)).isEmpty());
    }
    @Test void searchingFiltersAndFacetsAreSeparatedByColumnAndPublicState() throws Exception {
        Map<String,Object> first=input("talent","published"),second=input("talent","published"),draft=input("talent","draft");
        first.putAll(map("name","研发专家","organization","ACME实验室"));second.putAll(map("name","教育工作者","industry","教育培训","city","上海"));draft.putAll(map("industry","草稿行业","city","草稿城市"));
        create(first);create(second);create(draft);create(input("business","published"));
        Map<String,Object> list=call("GET","/showcases?kind=talent",null,null,200);assertEquals(2,items(list).size());assertEquals(List.of("教育培训","科技研发"),data(list).get("industries"));assertFalse(data(list).toString().contains("草稿城市"));
        assertEquals(1,items(call("GET","/showcases?kind=business",null,null,200)).size());
        assertEquals(1,items(call("GET","/showcases?kind=talent&q=acme&city=苏州&industry=科技研发",null,null,200)).size());
        assertEquals(0,items(call("GET","/showcases?kind=talent&q=研发&city=上海",null,null,200)).size());
        call("GET","/showcases?kind=invalid",null,null,400);call("GET","/showcases?kind=talent&q="+"a".repeat(101),null,null,400);
    }
    @Test void publicationRequiresConsentAndCompleteAccurateFields() throws Exception {
        for(Map<String,Object> change:List.of(map("consent",false),map("consent","true"),map("name","一"),map("title",""),map("summary","太短"),map("content","太短"),map("source",""),map("city",""),map("industry",""),map("website","javascript:alert(1)"),map("website","https://user:pass@example.com"),map("website","https:///bad"))) {
            Map<String,Object> body=input("talent","published");body.putAll(change);call("POST","/admin/showcases",admin,body,400);
        }
        Map<String,Object> business=input("business","published");business.put("organization","");call("POST","/admin/showcases",admin,business,400);
        assertTrue(store.all("showcase").isEmpty());
        create(map("requestId",id(),"kind","talent","status","draft","consent",false));
    }
    @Test void searchIncludesProfessionalAchievementsAndServicesButNeverDrafts() throws Exception {
        Map<String,Object> talent=input("talent","published"),business=input("business","published"),draft=input("talent","draft");
        talent.putAll(map("achievements","获得材料研发专业成果评审认可","services","提供技术转移交流"));
        business.putAll(map("achievements","建立华东地区物流网络","services","冷链运输合作"));
        draft.putAll(map("achievements","获得材料研发专业成果评审认可","services","提供技术转移交流"));
        Map<String,Object> person=create(talent),company=create(business);create(draft);
        for(String term:List.of("材料研发","技术转移")) {
            List<Map<String,Object>> found=items(call("GET","/showcases?kind=talent&q="+term,null,null,200));
            assertEquals(1,found.size());assertEquals(person.get("id"),found.get(0).get("id"));
        }
        for(String term:List.of("物流网络","冷链运输")) {
            List<Map<String,Object>> found=items(call("GET","/showcases?kind=business&q="+term,null,null,200));
            assertEquals(1,found.size());assertEquals(company.get("id"),found.get(0).get("id"));
        }
        assertTrue(items(call("GET","/showcases?kind=talent&q=冷链运输",null,null,200)).isEmpty());
    }
    @Test void invalidEditCannotChangePublishedDataAndSavingDraftHidesItsCover() throws Exception {
        String cover=upload(admin,"showcase",200);Map<String,Object> body=input("business","published");body.put("coverId",cover);
        Map<String,Object> row=create(body);String path="/showcases/"+s(row,"id");
        body.putAll(map("revision",row.get("revision"),"consent",false));
        call("PUT","/admin/showcases/"+s(row,"id"),admin,body,400);
        assertEquals(row.get("revision"),data(call("GET",path,null,null,200)).get("revision"));image(cover,null,200);
        body.put("status","draft");row=update(row,body);call("GET",path,null,null,404);image(cover,null,404);
        assertTrue(items(call("GET","/showcases?kind=business",null,null,200)).isEmpty());
        body.putAll(map("status","published","consent",true));update(row,body);call("GET",path,null,null,200);image(cover,null,200);
    }
    @Test void retriesAreIdempotentAndStaleChangesCannotOverwrite() throws Exception {
        Map<String,Object> body=input("talent","draft"),row=create(body),retry=create(body);assertEquals(row.get("id"),retry.get("id"));assertEquals(1,store.all("showcase").size());
        body.put("name","另一位人物");call("POST","/admin/showcases",admin,body,409);
        Map<String,Object> changed=update(row,body);call("PUT","/admin/showcases/"+s(row,"id"),admin,body,409);
        call("POST","/admin/showcases/"+s(row,"id")+"/withdraw",admin,map("revision",row.get("revision")),409);
        body.putAll(map("revision",changed.get("revision"),"kind","business"));call("PUT","/admin/showcases/"+s(row,"id"),admin,body,400);
        assertEquals("另一位人物",s(store.get("showcase",s(row,"id")),"name"));
    }
    @Test void concurrentWritesAcceptExactlyOneRevision() throws Exception {
        Map<String,Object> row=create(input("talent","draft"));String path="/admin/showcases/"+s(row,"id");
        CountDownLatch ready=new CountDownLatch(2),start=new CountDownLatch(1);ExecutorService pool=Executors.newFixedThreadPool(2);
        try {
            List<Future<Integer>> tasks=new ArrayList<>();
            for(String name:List.of("第一位编辑","第二位编辑")) tasks.add(pool.submit(()->{Map<String,Object> body=input("talent","draft");body.putAll(map("revision",row.get("revision"),"name",name));ready.countDown();start.await(10,TimeUnit.SECONDS);return mvc.perform(requestFor("PUT",path,admin,body)).andReturn().getResponse().getStatus();}));
            assertTrue(ready.await(10,TimeUnit.SECONDS));start.countDown();List<Integer> statuses=new ArrayList<>();for(Future<Integer> task:tasks)statuses.add(task.get(20,TimeUnit.SECONDS));Collections.sort(statuses);assertEquals(List.of(200,409),statuses);
            assertEquals(2,((Number)store.get("showcase",s(row,"id")).get("revision")).intValue());
        } finally {pool.shutdownNow();}
    }
    @Test void coverVisibilityTracksDraftPublicationReplacementAndWithdrawal() throws Exception {
        String first=upload(admin,"showcase",200);image(first,null,404);image(first,admin,200);
        String member=s(member("member","approved"),"token");image(first,member,404);
        Map<String,Object> body=input("talent","draft");body.put("coverId",first);Map<String,Object> row=create(body);image(first,null,404);
        body.put("status","published");row=update(row,body);image(first,null,200);
        String second=upload(admin,"showcase",200);body.put("coverId",second);row=update(row,body);image(first,null,404);image(second,null,200);
        call("POST","/admin/showcases/"+s(row,"id")+"/withdraw",admin,map("revision",row.get("revision")),200);image(second,null,404);image(second,admin,200);
    }
    @Test void replacingOrClearingCoverReleasesTheOldAttachmentForCleanup() throws Exception {
        String first=upload(admin,"showcase",200);Map<String,Object> body=input("talent","published");body.put("coverId",first);
        Map<String,Object> row=create(body);String second=upload(admin,"showcase",200);body.put("coverId",second);row=update(row,body);
        assertFalse(b(store.get("attachment",first),"linked"));image(first,null,404);
        body.put("coverId","");row=update(row,body);assertEquals("",s(row,"coverId"));assertFalse(b(store.get("attachment",second),"linked"));image(second,null,404);
        Map<String,Object> unused=store.get("attachment",first);unused.put("createdAt",java.time.Instant.now().minusSeconds(2L*86400).toString());store.save("attachment",unused);
        upload(admin,"showcase",200);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM syh_attachment WHERE id=?",Integer.class,first));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM syh_record WHERE kind='attachment' AND id=?",Integer.class,first));
    }
    @Test void coverScopeOwnershipReuseAndFailedValidationAreEnforced() throws Exception {
        String other=s(member("admin","approved"),"token");String foreign=upload(other,"showcase",200),wrongScope=upload(admin,"album",200),fresh=upload(admin,"showcase",200);
        for(String invalid:List.of(foreign,wrongScope)) {Map<String,Object> body=input("talent","published");body.put("coverId",invalid);call("POST","/admin/showcases",admin,body,403);}
        Map<String,Object> invalid=input("talent","published");invalid.putAll(map("name","","coverId",fresh));call("POST","/admin/showcases",admin,invalid,400);assertFalse(b(store.get("attachment",fresh),"linked"));
        Map<String,Object> valid=input("talent","published");valid.put("coverId",fresh);create(valid);
        Map<String,Object> reuse=input("business","published");reuse.put("coverId",fresh);call("POST","/admin/showcases",admin,reuse,403);
        assertEquals(1,store.all("showcase").size());image(fresh,null,200);
    }
}
