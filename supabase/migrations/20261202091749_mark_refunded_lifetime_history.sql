create function matchapp_account.mark_lifetime_refund() returns trigger language plpgsql security definer set search_path='' as $$
begin
    update matchapp_account.play_orders set status='refunded',event_at=greatest(event_at,new.verified_at)
        where order_key=new.token_hash and user_id=new.user_id and product='matchapp_adfree_lifetime';
    return new;
end $$;
revoke all on function matchapp_account.mark_lifetime_refund() from public,anon,authenticated;
create trigger mark_lifetime_history_refund after insert or update of state on matchapp_private.play_lifetime_purchases
for each row when (new.state='revoked') execute function matchapp_account.mark_lifetime_refund();
