from fastmcp.exceptions import ToolError as MCPToolError


class ToolError(MCPToolError):
    def __init__(self, code: str, message: str):
        self.code = code
        self.message = message
        super().__init__(f"{code}: {message}")
