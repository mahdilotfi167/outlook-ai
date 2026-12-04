from enum import StrEnum


class ToolRisk(StrEnum):
    READ = "read"
    WRITE = "write"
    DESTRUCTIVE = "destructive"


RISK = {
    name: risk
    for risk, names in {
        ToolRisk.READ: """get_mailbox_info list_folders list_messages search_messages get_message get_thread
            list_attachments read_attachment list_events get_event get_availability search_contacts resolve_name
            get_inbox_rules get_out_of_office""",
        ToolRisk.WRITE: """mark_read set_flag set_categories move_messages create_folder create_draft
            create_reply_draft update_draft create_event update_event""",
        ToolRisk.DESTRUCTIVE: "delete_messages delete_event delete_folder",
    }.items()
    for name in names.split()
}
