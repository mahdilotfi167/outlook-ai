"""Deterministic OpenAI-compatible provider for the synthetic mailbox suite."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL = "integration-model"


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, status=200):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def do_GET(self):
        self.reply({"object": "list", "data": [{"id": MODEL, "object": "model"}]})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        messages = body['messages']
        start = max(i for i, message in enumerate(messages) if message['role'] == 'user')
        prompt = str(messages[start]['content']).lower()
        results = [message['content'] for message in messages[start:] if message['role'] == 'tool']
        if 'force provider failure' in prompt:
            self.reply({'error': {'message': 'Invalid synthetic credential', 'type': 'invalid_request_error'}}, 401)
            return
        content, call = 'Synthetic Mailbox Integration', None
        if body.get('stream'):
            content = 'خلاصه ایمیل‌های آزمایشی' if 'خلاصه' in prompt else 'Synthetic mailbox summary complete.'
            if not results:
                call = ('list_messages', {'folder': 'inbox', 'limit': 1})
            elif len(results) == 1:
                item = json.loads(results[0])['items'][0]
                handle = item['handle']
                if 'reply' in prompt:
                    call = ('create_reply_draft', {'message': handle, 'mode': 'reply', 'body': 'Synthetic reply.'})
                elif 'delete' in prompt:
                    call = ('delete_messages', {'messages': [handle]})
                else:
                    call = ('get_message', {'message': handle})
            elif 'reply' in prompt:
                content = 'Saved to Drafts, not sent.'
            elif 'delete' in prompt:
                content = 'Delete decision recorded.'

        result = {'id': 'stub', 'created': 1, 'model': MODEL}
        if not body.get('stream'):
            self.reply({**result, 'object': 'chat.completion', 'choices': [
                {'index': 0, 'finish_reason': 'stop', 'message': {'role': 'assistant', 'content': content}},
            ]})
            return
        delta = {'role': 'assistant', 'content': content}
        if call:
            name, arguments = call
            delta = {'role': 'assistant', 'tool_calls': [{'index': 0, 'id': f'call_{name}_{start}',
                     'type': 'function', 'function': {'name': name, 'arguments': json.dumps(arguments)}}]}
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        for data, reason in ((delta, None), ({}, 'tool_calls' if call else 'stop')):
            chunk = {**result, 'object': 'chat.completion.chunk', 'choices': [
                {'index': 0, 'delta': data, 'finish_reason': reason},
            ]}
            self.wfile.write(f'data: {json.dumps(chunk)}\n\n'.encode())
        self.wfile.write(b'data: [DONE]\n\n')


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 8080), Handler).serve_forever()
