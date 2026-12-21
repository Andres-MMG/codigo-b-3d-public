---- MODULE Sharing ----
EXTENDS Naturals, FiniteSets
VARIABLES saved, allowed, live, used, retired, ownerActive
vars == <<saved, allowed, live, used, retired, ownerActive>>
Tokens == {1, 2, 3}

Init == /\ saved = FALSE /\ allowed = FALSE /\ ownerActive = TRUE
        /\ live = {} /\ used = {} /\ retired = {}

Save == /\ ownerActive /\ ~saved
        /\ saved' = TRUE /\ allowed' = FALSE /\ live' = {}
        /\ UNCHANGED <<ownerActive, used, retired>>

Publish == /\ ownerActive /\ saved /\ ~allowed
           /\ \E t \in (Tokens \ used) :
               /\ live' = {t} /\ used' = used \cup {t}
           /\ allowed' = TRUE /\ UNCHANGED <<saved, ownerActive, retired>>

CloseLink == /\ live' = {} /\ retired' = retired \cup live
             /\ allowed' = FALSE /\ UNCHANGED used
Withdraw == /\ allowed /\ CloseLink /\ UNCHANGED <<saved, ownerActive>>
Delete == /\ saved /\ saved' = FALSE /\ CloseLink /\ UNCHANGED ownerActive
DeleteAccount == /\ ownerActive /\ ownerActive' = FALSE /\ saved' = FALSE /\ CloseLink
ReadOnly == UNCHANGED vars
Next == Save \/ Publish \/ Withdraw \/ Delete \/ DeleteAccount \/ ReadOnly

PrivateByDefault == (live # {}) => (ownerActive /\ saved /\ allowed)
OnlyOneLink == Cardinality(live) <= 1
NeverRestoreRetired == live \cap retired = {}
NoOrphans == (~ownerActive => ~saved) /\ (allowed => live # {})
====
