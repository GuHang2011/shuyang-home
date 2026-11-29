package com.example.Kcsj.membership;

import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.util.stream.Collectors;
import static com.example.Kcsj.membership.MemberStore.*;
import static com.example.Kcsj.membership.MemberData.*;

/** Forum moderation and bilateral resource exchange share membership authorization. */
@RestController
@Transactional
public class CommunityController {
    private final MemberStore store;
    private final MemberAuth auth;
    private final ForumPolicy policy;
    private final MediaService media;
    public CommunityController(MemberStore store,MemberAuth auth,ForumPolicy policy,MediaService media) {this.store=store;this.auth=auth;this.policy=policy;this.media=media;}
    private List<Map<String,Object>> rows(String kind) {
        List<Map<String,Object>> rows=store.all(kind);rows.sort(Comparator.comparing((Map<String,Object>x)->s(x,"createdAt")).reversed());return rows;
    }
    private boolean owner(Map<String,Object> row,Map<String,Object> actor) {return actor!=null&&s(row,"authorId").equals(s(actor,"id"));}
    private boolean visible(Map<String,Object> row,Map<String,Object> actor) {return s(row,"status").equals("approved")||owner(row,actor)||policy.moderates(actor,s(row,"category"));}
    private Map<String,Object> publicRow(Map<String,Object> row,Map<String,Object> actor) {
        Map<String,Object> result=new LinkedHashMap<>(row);
        if(actor==null||(!owner(row,actor)&&!s(actor,"status").equals("approved")))result.remove("contact");
        if(!owner(row,actor)&&!auth.isStaff(actor)){result.remove("reviewNote");result.remove("reviewedBy");}
        return result;
    }
    private Map<String,Object> author(Map<String,Object> actor) {return map("id",id(),"authorId",s(actor,"id"),"authorName",s(actor,"name"),"status","pending","createdAt",now(),"reviewNote","");}
    private Map<String,Object> approvedMember(HttpServletRequest req) {Map<String,Object> actor=auth.require(req);auth.member(actor);return actor;}
    private Map<String,Object> moderate(String kind,String id,Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=auth.require(req),row=store.get(kind,id);
        if(kind.startsWith("forum_")){Map<String,Object> topic=kind.equals("forum_topic")?row:store.get("forum_topic",s(row,"topicId"));policy.requireModerator(actor,s(topic,"category"));}else if(!auth.isStaff(actor))throw new ApiException(403,"仅组织者可以审核资源");
        String next=choice(input,"status","approved","rejected","hidden");String current=s(row,"status");
        String note=text(input,"note",next.equals("approved")?0:2,300);
        if(kind.startsWith("forum_")){
            if(current.equals(next)&&s(actor,"id").equals(s(row,"reviewedBy"))&&note.equals(s(row,"reviewNote")))return ApiResponse.ok(row);
            if(input.containsKey("expectedStatus")&&!current.equals(input.get("expectedStatus")))throw new ApiException(409,"内容状态已变化，请刷新后重新审核");
        }
        if(!((current.equals("pending")&&(next.equals("approved")||next.equals("rejected")))||(current.equals("approved")&&next.equals("hidden"))||(current.equals("hidden")&&next.equals("approved"))))throw new ApiException(409,"内容已被处理，请刷新列表");
        row.putAll(map("status",next,"reviewNote",note,"reviewedBy",s(actor,"id")));
        if(kind.equals("forum_topic")&&next.equals("hidden"))ForumPromotion.clear(row);
        store.save(kind,row);auth.audit(actor,kind+"."+next,id);return ApiResponse.ok(row);
    }
    private List<String> photoIds(Map<String,Object> input){
        Object value=input.get("photoIds");if(value==null)return Collections.emptyList();
        if(!(value instanceof List)||((List<?>)value).size()>9)throw new ApiException(400,"每次最多上传9张照片");
        List<String> ids=new ArrayList<>();
        for(Object item:(List<?>)value){if(!(item instanceof String)||((String)item).isEmpty()||((String)item).length()>80||ids.contains(item))throw new ApiException(400,"照片列表无效或包含重复照片");ids.add((String)item);}
        return ids;
    }
    private Map<String,Long> publicReplyCounts(Map<String,Object> actor) {
        Set<String> hidden=actor==null?Collections.emptySet():store.all("member_block").stream()
            .filter(r->b(r,"active")&&s(r,"ownerId").equals(s(actor,"id")))
            .map(r->s(r,"targetId")).collect(Collectors.toSet());
        return store.all("forum_reply").stream()
            .filter(r->s(r,"status").equals("approved")&&!hidden.contains(s(r,"authorId")))
            .collect(Collectors.groupingBy(r->s(r,"topicId"),Collectors.counting()));
    }
    private Map<String,Object> topicView(Map<String,Object> topic,Map<String,Object> actor,long publicReplies) {
        Map<String,Object> result=publicRow(topic,actor);result.put("canModerate",policy.moderates(actor,s(topic,"category")));
        if(!s(topic,"forwardedTopicId").isEmpty()){Optional<Map<String,Object>> source=store.all("forum_topic").stream().filter(r->s(r,"id").equals(s(topic,"forwardedTopicId"))&&s(r,"status").equals("approved")&&policy.canRead(actor,s(r,"category"))&&!policy.hiddenAuthor(actor,s(r,"authorId"))).findFirst();result.put("forwarded",source.isPresent()?pick(source.get(),"id","title","content","authorName","audio","photos","category","discussionType","sourceName","sourceUrl"):map("unavailable",true));}
        result.putAll(map("pinned",s(topic,"status").equals("approved")&&b(topic,"pinned"),"hot",s(topic,"status").equals("approved")&&b(topic,"hot"),"promotionRevision",ForumPromotion.revision(topic)));
        result.put("replyCount",publicReplies);return result;
    }
    private Map<String,Object> replyView(Map<String,Object> reply,Map<String,Object> actor,Map<String,Object> topic,Map<String,Map<String,Object>> byId){
        Map<String,Object> view=publicRow(reply,actor);view.put("canModerate",policy.moderates(actor,s(topic,"category")));view.put("category",s(topic,"category"));
        if(!s(reply,"parentId").isEmpty()){
            Map<String,Object> parent=byId.get(s(reply,"parentId"));
            view.put("quoted",parent!=null&&s(parent,"status").equals("approved")&&!policy.hiddenAuthor(actor,s(parent,"authorId"))?pick(parent,"floor","content","authorName","audio","photos"):map("unavailable",true));
        }
        return view;
    }
    // Reserve existing numbers first so displaying old rows never shifts a later valid floor.
    private List<Map<String,Object>> numberedReplies(String topicId,boolean persist) {
        List<Map<String,Object>> history=store.all("forum_reply").stream().filter(r->topicId.equals(s(r,"topicId")))
            .sorted(Comparator.comparing((Map<String,Object> r)->java.time.Instant.parse(s(r,"createdAt"))).thenComparing(r->s(r,"id")))
            .collect(Collectors.toList());
        Set<Long> reserved=new HashSet<>();
        Set<String> toNumber=new HashSet<>();
        for(Map<String,Object> row:history){
            long floor=row.get("floor") instanceof Number n?n.longValue():0;
            if(floor<=0||!reserved.add(floor))toNumber.add(s(row,"id"));
        }
        long last=0;
        for(Map<String,Object> row:history){
            if(toNumber.contains(s(row,"id"))){
                do {last++;} while(reserved.contains(last));
                row.put("floor",last);
                if(persist)store.save("forum_reply",row);
            }else last=Math.max(last,((Number)row.get("floor")).longValue());
        }
        history.sort(Comparator.comparingLong(row->((Number)row.get("floor")).longValue()));
        return history;
    }
    @GetMapping("/forum/topics") public Map<String,Object> topics(HttpServletRequest req) {
        Map<String,Object> actor=auth.optional(req);Map<String,Long> counts=publicReplyCounts(actor);
        return ApiResponse.ok(rows("forum_topic").stream().filter(x->s(x,"status").equals("approved")&&policy.canRead(actor,s(x,"category"))&&!policy.hiddenAuthor(actor,s(x,"authorId"))).sorted(ForumPromotion.order()).map(x->topicView(x,actor,counts.getOrDefault(s(x,"id"),0L))).collect(Collectors.toList()));
    }
    @GetMapping("/my/forum") public Map<String,Object> myTopics(HttpServletRequest req) {
        Map<String,Object> actor=auth.require(req);Map<String,Long> counts=publicReplyCounts(actor);
        return ApiResponse.ok(rows("forum_topic").stream().filter(x->owner(x,actor)).map(x->topicView(x,actor,counts.getOrDefault(s(x,"id"),0L))).collect(Collectors.toList()));
    }
    @GetMapping("/forum/topics/{id}") public Map<String,Object> topic(@PathVariable String id,HttpServletRequest req) {
        Map<String,Object> actor=auth.optional(req),topic=store.get("forum_topic",id);
        policy.participating(actor,s(topic,"category"),false);
        if(s(topic,"status").equals("deleted")||policy.hiddenAuthor(actor,s(topic,"authorId"))||!visible(topic,actor))throw new ApiException(404,"话题不存在或尚未公开");
        List<Map<String,Object>> history=numberedReplies(id,false);
        Map<String,Map<String,Object>> byId=history.stream().collect(Collectors.toMap(r->s(r,"id"),r->r));
        List<Map<String,Object>> replies=history.stream().filter(x->(visible(x,actor)||policy.moderates(actor,s(topic,"category")))&&!policy.hiddenAuthor(actor,s(x,"authorId")))
            .map(x->replyView(x,actor,topic,byId)).collect(Collectors.toList());
        long publicReplies=replies.stream().filter(r->s(r,"status").equals("approved")).count();
        return ApiResponse.ok(map("topic",topicView(topic,actor,publicReplies),"replies",replies));
    }
    @PostMapping("/forum/topics") public Map<String,Object> createTopic(@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=approvedMember(req);auth.limit("forum:"+s(actor,"id"),20);Map<String,Object> topic=author(actor);
        String audioId=text(input,"audioId",0,80);List<String> photos=photoIds(input);
        topic.putAll(map("title",text(input,"title",2,80),"content",text(input,"content",audioId.isEmpty()&&photos.isEmpty()?10:0,5000),"category",choice(input,"category",ForumPolicy.BOARDS.toArray(new String[0])),"locked",false));
        topic.putAll(ForumPolicy.railwayMetadata(input,s(topic,"category")));
        policy.participating(actor,s(topic,"category"),true);
        String forward=text(input,"forwardedTopicId",0,80);if(!forward.isEmpty()){Map<String,Object> source=store.get("forum_topic",forward);policy.participating(actor,s(source,"category"),false);if(!policy.canRead(actor,s(source,"category"))||!s(source,"status").equals("approved")||policy.hiddenAuthor(actor,s(source,"authorId")))throw new ApiException(404,"原帖不可转发");topic.put("forwardedTopicId",forward);}
        if(!audioId.isEmpty())topic.put("audio",media.bindForum(audioId,"forum_topic",s(topic,"id"),actor));
        topic.put("photos",media.bindForumPhotos(photos,"forum_topic",s(topic,"id"),actor));
        store.save("forum_topic",topic);auth.audit(actor,"forum.create",s(topic,"id"));return ApiResponse.ok(topic);
    }
    @PostMapping("/forum/topics/{id}/replies") public Map<String,Object> reply(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=approvedMember(req),topic=store.get("forum_topic",id);
        if(!s(topic,"status").equals("approved")||b(topic,"locked"))throw new ApiException(409,"话题尚未公开或已关闭回复");
        policy.participating(actor,s(topic,"category"),true);if(policy.blocked(s(actor,"id"),s(topic,"authorId")))throw new ApiException(403,"拉黑后不能向对方的话题回复");
        String audioId=text(input,"audioId",0,80);List<String> photos=photoIds(input);
        auth.limit("reply:"+s(actor,"id"),30);Map<String,Object> reply=author(actor);reply.putAll(map("topicId",id,"content",text(input,"content",audioId.isEmpty()&&photos.isEmpty()?2:0,2000)));
        List<Map<String,Object>> history=numberedReplies(id,true);
        long last=history.isEmpty()?0:((Number)history.getLast().get("floor")).longValue();
        reply.put("floor",last+1);String parent=text(input,"parentId",0,80);
        if(!parent.isEmpty()) {
            Map<String,Object> quoted=store.get("forum_reply",parent);
            if(!s(quoted,"topicId").equals(id)||!s(quoted,"status").equals("approved")||policy.hiddenAuthor(actor,s(quoted,"authorId")))throw new ApiException(400,"引用的楼层已不可用");
            if(policy.blocked(s(actor,"id"),s(quoted,"authorId")))throw new ApiException(403,"拉黑后不能引用对方的回复");
            reply.put("parentId",parent);
        }
        if(!audioId.isEmpty())reply.put("audio",media.bindForum(audioId,"forum_reply",s(reply,"id"),actor));
        reply.put("photos",media.bindForumPhotos(photos,"forum_reply",s(reply,"id"),actor));
        store.save("forum_reply",reply);auth.audit(actor,"forum.reply",s(reply,"id"));return ApiResponse.ok(reply);
    }
    @PostMapping("/forum/topics/{id}/lock") public Map<String,Object> lock(@PathVariable String id,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=auth.require(req),topic=store.get("forum_topic",id);
        if(!owner(topic,actor)&&!policy.moderates(actor,s(topic,"category")))throw new ApiException(403,"只有作者或组织者可以关闭话题");
        if(b(topic,"locked"))return ApiResponse.ok(topic);
        topic.put("locked",true);store.save("forum_topic",topic);auth.audit(actor,"forum.lock",id);return ApiResponse.ok(topic);
    }
    @GetMapping("/admin/forum") public Map<String,Object> manageForum(HttpServletRequest req) {
        Map<String,Object> actor=auth.require(req);if(!ForumPolicy.BOARDS.stream().anyMatch(b->policy.moderates(actor,b)))throw new ApiException(403,"仅版主可以查看管理队列");
        return ApiResponse.ok(map("topics",rows("forum_topic").stream().filter(r->policy.moderates(actor,s(r,"category"))).collect(Collectors.toList()),"replies",rows("forum_reply").stream().filter(r->policy.moderates(actor,s(store.get("forum_topic",s(r,"topicId")),"category"))).collect(Collectors.toList())));
    }
    @PostMapping("/forum/topics/{id}/review") public Map<String,Object> reviewTopic(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {return moderate("forum_topic",id,input,req);}
    @PostMapping("/forum/replies/{id}/review") public Map<String,Object> reviewReply(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {return moderate("forum_reply",id,input,req);}

    @GetMapping("/resources") public Map<String,Object> resources(HttpServletRequest req) {
        Map<String,Object> actor=auth.optional(req);return ApiResponse.ok(rows("resource").stream().filter(x->s(x,"status").equals("approved")).map(x->publicRow(x,actor)).collect(Collectors.toList()));
    }
    @GetMapping("/my/resources") public Map<String,Object> myResources(HttpServletRequest req) {
        Map<String,Object> actor=auth.require(req);return ApiResponse.ok(rows("resource").stream().filter(x->owner(x,actor)).collect(Collectors.toList()));
    }
    @PostMapping("/resources") public Map<String,Object> createResource(@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=approvedMember(req);auth.limit("resource:"+s(actor,"id"),20);Map<String,Object> resource=author(actor);
        resource.putAll(map("title",text(input,"title",2,80),"offering",text(input,"offering",5,2000),"seeking",text(input,"seeking",5,2000),
            "category",choice(input,"category","技能服务","闲置物品","场地设备","信息渠道"),"district",text(input,"district",2,80),"contact",text(input,"contact",0,80),"availability","available"));
        store.save("resource",resource);auth.audit(actor,"resource.create",s(resource,"id"));return ApiResponse.ok(resource);
    }
    @GetMapping("/admin/resources") public Map<String,Object> manageResources(HttpServletRequest req) {auth.staff(req);return ApiResponse.ok(map("resources",rows("resource"),"exchanges",rows("exchange")));}
    @PostMapping("/resources/{id}/review") public Map<String,Object> reviewResource(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {return moderate("resource",id,input,req);}
    @PostMapping("/resources/{id}/close") public Map<String,Object> closeResource(@PathVariable String id,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=auth.require(req),resource=store.get("resource",id);
        if(!owner(resource,actor)&&!auth.isStaff(actor))throw new ApiException(403,"只能关闭自己的资源");
        if(s(resource,"availability").equals("reserved"))throw new ApiException(409,"资源正在交换中，请先处理交换记录");
        resource.put("availability","closed");store.save("resource",resource);
        for(Map<String,Object> exchange:store.all("exchange"))if(s(exchange,"resourceId").equals(id)&&s(exchange,"status").equals("pending")){exchange.put("status","unavailable");store.save("exchange",exchange);}
        auth.audit(actor,"resource.close",id);return ApiResponse.ok(resource);
    }
    @PostMapping("/resources/{id}/requests") public Map<String,Object> requestExchange(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=approvedMember(req),resource=store.get("resource",id);
        if(owner(resource,actor))throw new ApiException(400,"不能向自己的资源发起交换");
        Map<String,Object> target=store.get("user",s(resource,"authorId"));if(!b(target,"enabled"))throw new ApiException(409,"资源发布者暂时无法回应");
        String message=text(input,"message",5,1000),contact=text(input,"contact",2,80);
        for(Map<String,Object> row:store.all("exchange"))if(s(row,"resourceId").equals(id)&&s(row,"requesterId").equals(s(actor,"id"))&&Arrays.asList("pending","accepted").contains(s(row,"status")))return ApiResponse.ok(row);
        if(!s(resource,"status").equals("approved")||!s(resource,"availability").equals("available"))throw new ApiException(409,"资源当前不可申请交换");
        auth.limit("exchange:"+s(actor,"id"),20);
        Map<String,Object> exchange=map("id",id(),"resourceId",id,"resourceTitle",s(resource,"title"),"ownerId",s(resource,"authorId"),"ownerName",s(resource,"authorName"),
            "requesterId",s(actor,"id"),"requesterName",s(actor,"name"),"message",message,"contact",contact,"ownerContact",s(resource,"contact"),"status","pending","ownerConfirmed",false,"requesterConfirmed",false,"createdAt",now());
        store.save("exchange",exchange);auth.audit(actor,"exchange.request",s(exchange,"id"));return ApiResponse.ok(exchange);
    }
    @GetMapping("/my/exchanges") public Map<String,Object> myExchanges(HttpServletRequest req) {
        Map<String,Object> actor=auth.require(req);return ApiResponse.ok(rows("exchange").stream().filter(x->s(x,"requesterId").equals(s(actor,"id"))||s(x,"ownerId").equals(s(actor,"id"))).collect(Collectors.toList()));
    }
    @PostMapping("/exchanges/{id}/action") public Map<String,Object> exchangeAction(@PathVariable String id,@RequestBody Map<String,Object> input,HttpServletRequest req) {
        store.lockWrites();Map<String,Object> actor=approvedMember(req),row=store.get("exchange",id),resource=store.get("resource",s(row,"resourceId"));
        boolean isOwner=s(row,"ownerId").equals(s(actor,"id")),isRequester=s(row,"requesterId").equals(s(actor,"id"));
        if(!isOwner&&!isRequester)throw new ApiException(403,"只能处理自己参与的交换");
        String action=choice(input,"action","accept","reject","cancel","confirm");String state=s(row,"status");
        if(action.equals("accept")||action.equals("reject")) {
            if(!isOwner)throw new ApiException(403,"仅资源发布者可接受或拒绝交换");
            if(!state.equals("pending"))throw new ApiException(409,"申请已处理，请刷新记录");
            if(action.equals("accept")) {
                if(!s(resource,"availability").equals("available")||!s(resource,"status").equals("approved"))throw new ApiException(409,"资源当前不可交换");
                Map<String,Object> requester=store.get("user",s(row,"requesterId"));if(!b(requester,"enabled")||!s(requester,"status").equals("approved"))throw new ApiException(409,"申请者账号状态不允许交换");
                resource.put("availability","reserved");store.save("resource",resource);row.put("status","accepted");
                for(Map<String,Object> other:store.all("exchange"))if(!s(other,"id").equals(id)&&s(other,"resourceId").equals(s(resource,"id"))&&s(other,"status").equals("pending")){other.put("status","unavailable");store.save("exchange",other);}
            } else row.put("status","rejected");
        } else if(action.equals("cancel")) {
            if(!isRequester)throw new ApiException(403,"仅申请者可取消申请");
            if(!state.equals("pending"))throw new ApiException(409,"只能取消尚未接受的申请");row.put("status","cancelled");
        } else {
            if(state.equals("completed"))return ApiResponse.ok(row);
            if(!state.equals("accepted"))throw new ApiException(409,"接受交换后才可确认完成");
            row.put(isOwner?"ownerConfirmed":"requesterConfirmed",true);
            if(b(row,"ownerConfirmed")&&b(row,"requesterConfirmed")){row.put("status","completed");resource.put("availability","exchanged");store.save("resource",resource);}
        }
        row.put("updatedAt",now());store.save("exchange",row);auth.audit(actor,"exchange."+action,id);return ApiResponse.ok(row);
    }
}
